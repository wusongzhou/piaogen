"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Bot, Check, Copy, Send, Sparkles, Trash2, User } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ChatMarkdown } from "@/components/chat-markdown";
import { EASE_EDITORIAL, SPRING_SOFT } from "@/components/motion-primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import type { ChatTurnMessage } from "@/lib/agent/chat-service";
import type { AiUsageStats } from "@/lib/types";

interface DisplayChatMessage extends ChatTurnMessage {
  usage?: AiUsageStats;
}

const PRESET_QUESTIONS = [
  "分析我最近 30 天的消费结构和支出重点",
  "餐饮美食一共花了多少？最常在哪家店消费？",
  "财付通和抖音支付分别消费了多少金额？",
  "帮我总结最近单日消费最高的是哪一天，买了什么？",
];

function formatToolLabel(toolName: string): string {
  if (toolName.includes("get_bill_summary")) return "正在统计账单汇总";
  if (toolName.includes("search_bill_transactions")) return "正在检索消费明细";
  if (toolName.includes("list_unsynced_cmb_emails")) return "正在扫描账单邮件";
  if (toolName.includes("read_cmb_email_content")) return "正在读取邮件正文";
  return "正在查询账单数据";
}

interface AiChatSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  codebuddyReady: boolean;
  onChatCompleted?: () => void;
}

export function AiChatSheet({
  open,
  onOpenChange,
  codebuddyReady,
  onChatCompleted,
}: AiChatSheetProps) {
  const [messages, setMessages] = useState<DisplayChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !shouldAutoScrollRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  function handleBodyScroll() {
    const el = scrollRef.current;
    if (!el) return;
    shouldAutoScrollRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  async function handleCopyMessage(idx: number, text: string) {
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
  }

  function handleClearChat() {
    if (loading) return;
    setMessages([]);
    setActiveTool(null);
    setCopiedIdx(null);
  }

  async function askQuestion(questionText: string) {
    const q = questionText.trim();
    if (!q || loading) return;

    shouldAutoScrollRef.current = true;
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
                onChatCompleted?.();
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
            // ignore
          }
        }
      }
    } catch (err) {
      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = {
          role: "assistant",
          content: err instanceof Error ? err.message : "AI 账单助手响应失败",
        };
        return next;
      });
    } finally {
      setLoading(false);
      setActiveTool(null);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex h-[100dvh] w-full flex-col gap-0 overflow-hidden border-l border-border bg-background p-0 sm:max-w-xl">
        <SheetHeader className="shrink-0 flex-row items-center justify-between gap-2 border-b border-border/80 bg-card/60 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5 pl-4 pr-12 backdrop-blur-sm sm:pt-4 sm:pb-4 sm:pl-6">
          <div className="min-w-0">
            <SheetTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
              <span className="flex size-7 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
                <Sparkles className="size-3.5" />
              </span>
              AI 账单分析助手
            </SheetTitle>
            <SheetDescription className="sr-only">
              AI 账单分析助手
            </SheetDescription>
          </div>
          {messages.length > 0 && !loading && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleClearChat}
              className="shrink-0 gap-1 rounded-full px-2.5 text-muted-foreground hover:text-foreground"
            >
              <Trash2 className="size-3.5" />
              清空
            </Button>
          )}
        </SheetHeader>

        <div
          ref={scrollRef}
          onScroll={handleBodyScroll}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6"
        >
          {messages.length === 0 ? (
            <div className="py-2">
              <div className="flex flex-col gap-2.5">
                {PRESET_QUESTIONS.map((q, idx) => (
                  <motion.button
                    key={q}
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.28,
                      delay: idx * 0.045,
                      ease: EASE_EDITORIAL,
                    }}
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => askQuestion(q)}
                    className="cursor-pointer rounded-xl border border-border bg-card px-4 py-3 text-left text-sm text-foreground transition-colors hover:border-brand/50 hover:bg-brand-soft/35"
                  >
                    {q}
                  </motion.button>
                ))}
              </div>
              {!codebuddyReady && (
                <Alert className="mt-3 border-[#E3C9BA] bg-[#FAF1EB] text-[#6B3A24]">
                  <AlertTriangle className="size-4 text-brand-deep" />
                  <AlertDescription className="text-xs leading-relaxed text-[#6B3A24]">
                    <span>
                      提示：当前未检测到{" "}
                      <code className="rounded bg-[#EFE1D8] px-1.5 py-0.5 font-mono text-[11px] text-[#3D2419]">
                        CODEBUDDY_API_KEY
                      </code>
                      ，提问前请先在环境变量中配置。
                    </span>
                  </AlertDescription>
                </Alert>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((m, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 8, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={SPRING_SOFT}
                  className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {m.role === "assistant" && (
                    <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
                      <Bot className="size-4" />
                    </div>
                  )}
                  <div
                    className={`min-w-0 ${m.role === "user" ? "max-w-[85%]" : "max-w-[94%] space-y-1.5 sm:max-w-[92%]"}`}
                  >
                    <div
                      className={`break-words [overflow-wrap:anywhere] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.role === "user"
                          ? "rounded-tr-sm bg-[#EAE6DC] text-foreground whitespace-pre-wrap"
                          : "rounded-tl-sm border border-border/80 bg-card text-foreground"
                      }`}
                    >
                      {m.content ? (
                        m.role === "assistant" ? (
                          <ChatMarkdown content={m.content} />
                        ) : (
                          m.content
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <Spinner className="size-3.5 text-brand-deep" />
                          {activeTool ? `${formatToolLabel(activeTool)}...` : "思考与查账中..."}
                        </span>
                      )}
                    </div>
                    {m.role === "assistant" && m.content && (
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          {m.usage ? (
                            <>
                              {m.usage.model ?? "SDK 默认"} ·{" "}
                              {m.usage.inputTokens.toLocaleString("zh-CN")} in /{" "}
                              {m.usage.outputTokens.toLocaleString("zh-CN")} out
                              {m.usage.cacheReadTokens > 0
                                ? ` / ${m.usage.cacheReadTokens.toLocaleString("zh-CN")} cache`
                                : ""}
                              {m.usage.costUsd > 0
                                ? ` · $${m.usage.costUsd < 0.01 ? m.usage.costUsd.toFixed(4) : m.usage.costUsd.toFixed(3)}`
                                : ""}
                            </>
                          ) : null}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => handleCopyMessage(idx, m.content)}
                          className="h-6 shrink-0 gap-1 rounded-md px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="size-3 text-sage" />
                              已复制
                            </>
                          ) : (
                            <>
                              <Copy className="size-3" />
                              复制
                            </>
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                  {m.role === "user" && (
                    <div className="mt-0.5 hidden size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground/80 sm:flex">
                      <User className="size-4" />
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-border/80 bg-card/60 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
          <AnimatePresence>
            {activeTool && (
              <motion.div
                key={activeTool}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
                className="mb-2"
              >
                <Badge variant="secondary" className="gap-1.5 text-[11px]">
                  <span className="relative flex size-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-75" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-brand" />
                  </span>
                  {formatToolLabel(activeTool)}...
                </Badge>
              </motion.div>
            )}
          </AnimatePresence>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              askQuestion(input);
            }}
            className="flex gap-2"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              enterKeyHint="send"
              placeholder="输入想问的账单问题..."
              className="h-10 rounded-xl bg-card text-base sm:text-sm"
              disabled={loading}
            />
            <Button
              type="submit"
              className="h-10 rounded-xl px-4"
              disabled={loading || !input.trim()}
            >
              {loading ? (
                <Spinner className="size-4" />
              ) : (
                <Send className="size-4" />
              )}
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}
