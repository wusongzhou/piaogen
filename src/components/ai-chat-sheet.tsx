"use client";

import { Sparkles, Trash2 } from "lucide-react";
import { AiChatPanel } from "@/components/ai-chat-panel";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { UseBillChatResult } from "@/lib/use-bill-chat";

interface AiChatSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  codebuddyReady: boolean;
  chat: UseBillChatResult;
}

export function AiChatSheet({
  open,
  onOpenChange,
  codebuddyReady,
  chat,
}: AiChatSheetProps) {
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
          {chat.messages.length > 0 && !chat.loading && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={chat.clearChat}
              className="shrink-0 gap-1 rounded-full px-2.5 text-muted-foreground hover:text-foreground"
            >
              <Trash2 className="size-3.5" />
              清空
            </Button>
          )}
        </SheetHeader>

        <AiChatPanel
          chat={chat}
          codebuddyReady={codebuddyReady}
          variant="sheet"
        />
      </SheetContent>
    </Sheet>
  );
}
