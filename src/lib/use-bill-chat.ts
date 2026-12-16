"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatTurnMessage } from "@/lib/agent/chat-service";
import type { AiUsageStats } from "@/lib/types";

export interface DisplayChatMessage extends ChatTurnMessage {
  usage?: AiUsageStats;
}

export const PRESET_QUESTIONS = [
  "分析我最近 30 天的消费结构和支出重点",
  "餐饮美食一共花了多少？最常在哪家店消费？",
  "财付通和抖音支付分别消费了多少金额？",
  "帮我总结最近单日消费最高的是哪一天，买了什么？",
];

export function formatToolLabel(toolName: string): string {
  if (toolName.includes("get_bill_summary")) return "正在统计账单汇总";
  if (toolName.includes("search_bill_transactions")) return "正在检索消费明细";
  if (toolName.includes("list_unsynced_cmb_emails")) return "正在扫描账单邮件";
  if (toolName.includes("read_cmb_email_content")) return "正在读取邮件正文";
  return "正在查询账单数据";
}

export interface UseBillChatOptions {
  onChatCompleted?: () => void;
}

export interface UseBillChatResult {
  messages: DisplayChatMessage[];
  input: string;
  setInput: (value: string) => void;
  loading: boolean;
  activeTool: string | null;
  copiedIdx: number | null;
  askQuestion: (questionText: string) => Promise<void>;
  clearChat: () => void;
  copyMessage: (idx: number, text: string) => Promise<void>;
}

/** Shared SSE bill-chat state so mobile AI tab and desktop sheet stay in sync. */
export function useBillChat({
  onChatCompleted,
}: UseBillChatOptions = {}): UseBillChatResult {
  const [messages, setMessages] = useState<DisplayChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const onChatCompletedRef = useRef(onChatCompleted);

  useEffect(() => {
    onChatCompletedRef.current = onChatCompleted;
  }, [onChatCompleted]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const copyMessage = useCallback(async (idx: number, text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedIdx(idx);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedIdx(null);
      }, 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  }, []);

  const clearChat = useCallback(() => {
    if (loading) return;
    setMessages([]);
    setActiveTool(null);
    setCopiedIdx(null);
  }, [loading]);

  const askQuestion = useCallback(
    async (questionText: string) => {
      const q = questionText.trim();
      if (!q || loading) return;

      const historySnapshot: ChatTurnMessage[] = messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      setMessages((prev) => [
        ...prev,
        { role: "user", content: q },
        { role: "assistant", content: "" },
      ]);
      setInput("");
      setLoading(true);
      setActiveTool(null);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: q, history: historySnapshot }),
        });

        if (!res.body) {
          throw new Error("未收到流式响应");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            const line = frame.split("\n").find((l) => l.startsWith("data: "));
            if (!line) continue;
            try {
              const evt = JSON.parse(line.slice(6)) as {
                type: string;
                tool?: string;
                text?: string;
                usage?: AiUsageStats;
                message?: string;
              };
              if (evt.type === "tool_use" && evt.tool) {
                setActiveTool(evt.tool);
              } else if (evt.type === "text" || evt.type === "done") {
                setActiveTool(null);
                setMessages((prev) => {
                  const next = [...prev];
                  const last = next[next.length - 1];
                  if (last && last.role === "assistant") {
                    next[next.length - 1] = {
                      role: "assistant",
                      content: evt.text ?? last.content,
                      usage: evt.usage ?? last.usage,
                    };
                  }
                  return next;
                });
                if (evt.type === "done") {
                  onChatCompletedRef.current?.();
                }
              } else if (evt.type === "error") {
                setActiveTool(null);
                setMessages((prev) => {
                  const next = [...prev];
                  next[next.length - 1] = {
                    role: "assistant",
                    content: `请求出错：${evt.message ?? "未知错误"}`,
                  };
                  return next;
                });
              }
            } catch {
              // ignore malformed sse frame
            }
          }
        }
      } catch (err) {
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = {
            role: "assistant",
            content:
              err instanceof Error ? err.message : "AI 账单助手响应失败",
          };
          return next;
        });
      } finally {
        setLoading(false);
        setActiveTool(null);
      }
    },
    [loading, messages]
  );

  return {
    messages,
    input,
    setInput,
    loading,
    activeTool,
    copiedIdx,
    askQuestion,
    clearChat,
    copyMessage,
  };
}
