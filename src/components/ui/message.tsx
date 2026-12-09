"use client";

import { useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { EASE_EDITORIAL } from "@/components/motion-primitives";
import { cn } from "@/lib/utils";

export type MessageType = "success" | "error" | "warning" | "info";

export interface MessageItem {
  id: number;
  type: MessageType;
  content: string;
}

const MAX_MESSAGES = 4;
const DEFAULT_DURATIONS: Record<MessageType, number> = {
  success: 3000,
  error: 4200,
  warning: 3500,
  info: 3000,
};

const SERVER_SNAPSHOT: readonly MessageItem[] = [];

let nextId = 1;
let items: readonly MessageItem[] = [];
const timers = new Map<number, number>();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): readonly MessageItem[] {
  return items;
}

function getServerSnapshot(): readonly MessageItem[] {
  return SERVER_SNAPSHOT;
}

function clearTimer(id: number): void {
  const timer = timers.get(id);
  if (timer !== undefined && typeof window !== "undefined") {
    window.clearTimeout(timer);
  }
  timers.delete(id);
}

function dismissMessage(id: number): void {
  clearTimer(id);
  const filtered = items.filter((item) => item.id !== id);
  if (filtered.length !== items.length) {
    items = filtered;
    emit();
  }
}

function pushMessage(
  type: MessageType,
  content: string,
  durationMs = DEFAULT_DURATIONS[type]
): number {
  const id = nextId++;
  const next = [...items, { id, type, content }];
  while (next.length > MAX_MESSAGES) {
    const evicted = next.shift();
    if (evicted) clearTimer(evicted.id);
  }
  items = next;
  emit();

  if (typeof window !== "undefined" && durationMs > 0) {
    const timer = window.setTimeout(() => {
      dismissMessage(id);
    }, durationMs);
    timers.set(id, timer);
  }

  return id;
}

/** Global floating message helper matching Ant Design's `message.*` API. */
export const message = {
  success: (content: string, durationMs?: number) =>
    pushMessage("success", content, durationMs),
  error: (content: string, durationMs?: number) =>
    pushMessage("error", content, durationMs),
  warning: (content: string, durationMs?: number) =>
    pushMessage("warning", content, durationMs),
  info: (content: string, durationMs?: number) =>
    pushMessage("info", content, durationMs),
  dismiss: dismissMessage,
};

const TYPE_STYLES: Record<
  MessageType,
  { border: string; iconClass: string; Icon: typeof CheckCircle2 }
> = {
  success: {
    border: "border-[#D2DFCA]",
    iconClass: "text-sage",
    Icon: CheckCircle2,
  },
  error: {
    border: "border-destructive/30",
    iconClass: "text-destructive",
    Icon: XCircle,
  },
  warning: {
    border: "border-brand/35",
    iconClass: "text-brand-deep",
    Icon: AlertTriangle,
  },
  info: {
    border: "border-border",
    iconClass: "text-muted-foreground",
    Icon: Info,
  },
};

/** Global top-center message viewport mounted once in RootLayout. */
export function MessageHost() {
  const reduced = useReducedMotion() ?? false;
  const list = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 top-5 z-[120] flex flex-col items-center gap-2 px-4"
    >
      <AnimatePresence initial={false}>
        {list.map((item) => {
          const { border, iconClass, Icon } = TYPE_STYLES[item.type];
          return (
            <motion.div
              key={item.id}
              layout={!reduced}
              initial={
                reduced
                  ? { opacity: 0 }
                  : { opacity: 0, y: -14, scale: 0.96 }
              }
              animate={
                reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }
              }
              exit={
                reduced
                  ? { opacity: 0 }
                  : { opacity: 0, y: -10, scale: 0.96 }
              }
              transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
              role={item.type === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl border bg-background/95 px-4 py-2.5 text-sm text-foreground shadow-[0_12px_32px_-8px_rgba(20,20,19,0.16)] backdrop-blur-md",
                border
              )}
            >
              <Icon className={cn("size-4 shrink-0", iconClass)} />
              <span className="leading-snug">{item.content}</span>
              <button
                type="button"
                aria-label="关闭提示"
                onClick={() => dismissMessage(item.id)}
                className="ml-1 shrink-0 cursor-pointer rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
