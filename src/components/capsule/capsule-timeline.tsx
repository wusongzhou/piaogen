"use client";

import { motion } from "motion/react";
import { Pencil, Play, Timer, Trash2 } from "lucide-react";
import { formatTimeRange } from "@/components/capsule/capsule-helpers";
import { EASE_EDITORIAL } from "@/components/motion-primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatDurationLabel } from "@/lib/use-capsule-ticker";
import { cn } from "@/lib/utils";
import type { FlashCapsuleRecord } from "@/lib/types";

export interface CapsuleDayGroup {
  date: string;
  label: string;
  items: FlashCapsuleRecord[];
}

interface CapsuleTimelineProps {
  todayCount: number;
  todayDurationSec: number;
  historicalTags: string[];
  effectiveFilterTag: string | null;
  onSelectFilterTag: (tag: string | null) => void;
  loading: boolean;
  finishedCount: number;
  groupedRecords: CapsuleDayGroup[];
  restartingId: number | null;
  onRestart: (record: FlashCapsuleRecord) => void;
  onEdit: (record: FlashCapsuleRecord) => void;
  onDelete: (record: FlashCapsuleRecord) => void;
}

export function CapsuleTimeline({
  todayCount,
  todayDurationSec,
  historicalTags,
  effectiveFilterTag,
  onSelectFilterTag,
  loading,
  finishedCount,
  groupedRecords,
  restartingId,
  onRestart,
  onEdit,
  onDelete,
}: CapsuleTimelineProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-serif text-sm font-medium text-foreground">
          胶囊记录
        </h3>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          今日 {todayCount} 条 ·{" "}
          {todayDurationSec ? formatDurationLabel(todayDurationSec) : "0分钟"}
        </span>
      </div>

      {historicalTags.length > 0 && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => onSelectFilterTag(null)}
            className={cn(
              "shrink-0 cursor-pointer rounded-full border px-2.5 py-1 text-[11px] transition-colors",
              effectiveFilterTag === null
                ? "border-brand/50 bg-brand-soft font-medium text-brand-deep"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            全部
          </button>
          {historicalTags.map((item) => {
            const selected = effectiveFilterTag === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => onSelectFilterTag(selected ? null : item)}
                className={cn(
                  "shrink-0 cursor-pointer rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                  selected
                    ? "border-brand/50 bg-brand-soft font-medium text-brand-deep"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                {item}
              </button>
            );
          })}
        </div>
      )}

      {loading && finishedCount === 0 ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
          <Spinner className="size-3.5" />
          加载记录中...
        </div>
      ) : groupedRecords.length === 0 ? (
        <Empty className="bg-card/50 py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Timer />
            </EmptyMedia>
            <EmptyTitle className="text-sm">
              {effectiveFilterTag
                ? `「${effectiveFilterTag}」暂无记录`
                : "还没有封装的闪灵胶囊"}
            </EmptyTitle>
            <EmptyDescription className="text-xs">
              {effectiveFilterTag
                ? "切换标签查看其他记录"
                : "在上方开始计时或补录一条"}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="space-y-4">
          {groupedRecords.map((group) => (
            <div key={group.date} className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground/80">
                  {group.label}
                </span>
                <span className="font-mono tabular-nums">
                  {group.items.length} 条
                </span>
              </div>

              <div className="space-y-2">
                {group.items.map((rec) => (
                  <motion.div
                    key={rec.id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
                    className="flex items-start justify-between gap-2.5 rounded-xl border border-border/80 bg-card px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-foreground">
                          {rec.title}
                        </span>
                        {rec.tag && (
                          <Badge
                            variant="secondary"
                            className="rounded-full px-2 py-0 text-[10px]"
                          >
                            {rec.tag}
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                        <span className="text-muted-foreground">
                          {formatTimeRange(rec.started_at, rec.ended_at)}
                        </span>
                        <span className="font-medium text-brand-deep">
                          {formatDurationLabel(rec.duration_sec)}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 sm:gap-0.5">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            disabled={restartingId !== null}
                            onClick={() => onRestart(rec)}
                            className="size-8 rounded-full text-muted-foreground hover:text-brand-deep sm:size-6"
                            aria-label="再来一次"
                          >
                            {restartingId === rec.id ? (
                              <Spinner className="size-3.5 sm:size-3" />
                            ) : (
                              <Play className="size-3.5 sm:size-3" />
                            )}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>再来一次</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => onEdit(rec)}
                            className="size-8 rounded-full text-muted-foreground hover:text-foreground sm:size-6"
                            aria-label="编辑该条记录"
                          >
                            <Pencil className="size-3.5 sm:size-3" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>编辑</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => onDelete(rec)}
                            className="size-8 rounded-full text-muted-foreground hover:text-destructive sm:size-6"
                            aria-label="删除该条记录"
                          >
                            <Trash2 className="size-3.5 sm:size-3" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>删除</TooltipContent>
                      </Tooltip>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
