"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { ChatMarkdown } from "@/components/chat-markdown";
import { EASE_EDITORIAL, SPRING_SOFT } from "@/components/motion-primitives";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  formatToolLabel,
  PRESET_QUESTIONS,
  type UseBillChatResult,
} from "@/lib/use-bill-chat";
import { cn } from "@/lib/utils";

interface AiChatPanelProps {
  chat: UseBillChatResult;
  codebuddyReady: boolean;
  variant?: "page" | "sheet";
  className?: string;
}

export function AiChatPanel({
  chat,
  codebuddyReady,
  variant = "page",
  className,
}: AiChatPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !shouldAutoScrollRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [chat.messages]);

  function handleBodyScroll() {
    const el = scrollRef.current;
    if (!el) return;
    shouldAutoScrollRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  function handleAsk(question: string) {
    shouldAutoScrollRef.current = true;
    void chat.askQuestion(question);
  }

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <div
        ref={scrollRef}
        onScroll={handleBodyScroll}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6",
          variant === "page" ? "py-4 sm:py-5" : "py-5"
        )}
      >
        {chat.messages.length === 0 ? (
          <div className={variant === "page" ? "py-3" : "py-2"}>
            {variant === "page" && (
              <div className="mb-5 flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
                  <Sparkles className="size-4" />
                </span>
                <h2 className="font-serif text-xl font-medium tracking-tight text-foreground">
                  想查点什么？
                </h2>
              </div>
            )}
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
                  onClick={() => handleAsk(q)}
                  className={cn(
                    "cursor-pointer border border-border/80 bg-card px-4 py-3 text-left text-sm text-foreground transition-colors hover:border-brand/50 hover:bg-brand-soft/35 active:scale-[0.99]",
                    variant === "page" ? "rounded-2xl" : "rounded-xl"
                  )}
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
            {chat.messages.map((m, idx) => (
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
                        {chat.activeTool
                          ? `${formatToolLabel(chat.activeTool)}...`
                          : "思考与查账中..."}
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
                        onClick={() => void chat.copyMessage(idx, m.content)}
                        className="h-6 shrink-0 gap-1 rounded-md px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        {chat.copiedIdx === idx ? (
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

      <div
        className={cn(
          "shrink-0 border-t border-border/80",
          variant === "page"
            ? "bg-background/95 px-3 py-2.5 backdrop-blur-md sm:px-4 sm:py-3"
            : "bg-card/60 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))]"
        )}
      >
        <AnimatePresence>
          {chat.activeTool && (
            <motion.div
              key={chat.activeTool}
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
                {formatToolLabel(chat.activeTool)}...
              </Badge>
            </motion.div>
          )}
        </AnimatePresence>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk(chat.input);
          }}
          className="flex gap-2"
        >
          <Input
            value={chat.input}
            onChange={(e) => chat.setInput(e.target.value)}
            enterKeyHint="send"
            placeholder="输入想问的账单问题..."
            className={cn(
              "h-10 bg-card text-base sm:text-sm",
              variant === "page" ? "rounded-full px-4" : "rounded-xl"
            )}
            disabled={chat.loading}
          />
          <Button
            type="submit"
            className={cn(
              "h-10 shrink-0",
              variant === "page" ? "w-10 rounded-full p-0" : "rounded-xl px-4"
            )}
            disabled={chat.loading || !chat.input.trim()}
            aria-label="发送"
          >
            {chat.loading ? (
              <Spinner className="size-4" />
            ) : (
              <Send className="size-4" />
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
