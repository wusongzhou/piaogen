"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Play, Plus, Square, Timer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CapsuleEditDialog } from "@/components/capsule/capsule-edit-dialog";
import {
  computeQuickDurationRange,
  defaultManualRange,
  formatDayLabel,
  QUICK_DURATIONS,
} from "@/components/capsule/capsule-helpers";
import {
  CapsuleTimeline,
  type CapsuleDayGroup,
} from "@/components/capsule/capsule-timeline";
import { EASE_EDITORIAL } from "@/components/motion-primitives";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { nowChinaDate, parseChinaTimestamp } from "@/lib/time";
import {
  formatDurationLabel,
  formatTimerClock,
  useElapsedSeconds,
} from "@/lib/use-capsule-ticker";
import { cn } from "@/lib/utils";
import type { FlashCapsuleRecord, FlashCapsuleSummary } from "@/lib/types";

type RecordMode = "live" | "manual";

interface FlashCapsuleSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSummary: FlashCapsuleSummary | null;
  onSummaryChange: (summary: FlashCapsuleSummary) => void;
}

export function FlashCapsuleSheet({
  open,
  onOpenChange,
  initialSummary,
  onSummaryChange,
}: FlashCapsuleSheetProps) {
  const [summary, setSummary] = useState<FlashCapsuleSummary | null>(
    initialSummary
  );
  const [records, setRecords] = useState<FlashCapsuleRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<RecordMode>("live");
  const [title, setTitle] = useState("");
  const [tag, setTag] = useState("");
  const [manualRange, setManualRange] = useState(defaultManualRange);

  const [selectedFilterTag, setSelectedFilterTag] = useState<string | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [restartingId, setRestartingId] = useState<number | null>(null);

  const [editingRecord, setEditingRecord] = useState<FlashCapsuleRecord | null>(
    null
  );
  const [deletingRecord, setDeletingRecord] =
    useState<FlashCapsuleRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const modeRef = useRef(mode);
  const titleRef = useRef(title);
  const deletingRef = useRef(deleting);

  useEffect(() => {
    modeRef.current = mode;
    titleRef.current = title;
    deletingRef.current = deleting;
  }, [mode, title, deleting]);

  useEffect(() => {
    let cancelled = false;
    if (!open) {
      queueMicrotask(() => {
        if (cancelled) return;
        setEditingRecord(null);
        if (!deletingRef.current) setDeletingRecord(null);
      });
      return () => {
        cancelled = true;
      };
    }

    queueMicrotask(() => {
      if (cancelled) return;
      if (modeRef.current === "manual" && titleRef.current.trim() === "") {
        setManualRange(defaultManualRange());
      }
    });

    fetch("/api/capsules")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.summary) {
          setSummary(data.summary);
          onSummaryChange(data.summary);
        }
        if (Array.isArray(data.records)) {
          setRecords(data.records);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, onSummaryChange]);

  const activeSummary = summary ?? initialSummary;
  const activeCapsule = activeSummary?.active ?? null;
  const elapsedSec = useElapsedSeconds(activeCapsule?.started_at ?? null);
  const historicalTags = useMemo(
    () => activeSummary?.tags ?? [],
    [activeSummary]
  );

  const effectiveFilterTag =
    selectedFilterTag && historicalTags.includes(selectedFilterTag)
      ? selectedFilterTag
      : null;

  const finishedRecords = useMemo(() => {
    return records.filter((rec) => {
      if (rec.ended_at === null) return false;
      if (effectiveFilterTag && rec.tag !== effectiveFilterTag) return false;
      return true;
    });
  }, [records, effectiveFilterTag]);

  const groupedRecords = useMemo<CapsuleDayGroup[]>(() => {
    const todayStr = activeSummary?.today ?? nowChinaDate();
    const map = new Map<string, FlashCapsuleRecord[]>();
    for (const rec of finishedRecords) {
      const dateKey = rec.started_at.slice(0, 10);
      const bucket = map.get(dateKey);
      if (bucket) {
        bucket.push(rec);
      } else {
        map.set(dateKey, [rec]);
      }
    }
    return Array.from(map.entries()).map(([date, items]) => ({
      date,
      label: formatDayLabel(date, todayStr),
      items,
    }));
  }, [finishedRecords, activeSummary]);

  const manualDurationPreview = useMemo(() => {
    const startIso = parseChinaTimestamp(manualRange.start);
    const endIso = parseChinaTimestamp(manualRange.end);
    if (!startIso || !endIso) {
      return { valid: false, label: "请选择有效时间", invalidOrder: false };
    }
    const diffSec = Math.round(
      (Date.parse(endIso) - Date.parse(startIso)) / 1000
    );
    if (diffSec < 0) {
      return {
        valid: false,
        label: "结束时间不能早于开始时间",
        invalidOrder: true,
      };
    }
    return {
      valid: true,
      label: `时长 ${formatDurationLabel(diffSec)}`,
      invalidOrder: false,
    };
  }, [manualRange]);

  function applyServerState(data: {
    summary?: FlashCapsuleSummary;
    records?: FlashCapsuleRecord[];
  }) {
    if (data.summary) {
      setSummary(data.summary);
      onSummaryChange(data.summary);
    }
    if (Array.isArray(data.records)) {
      setRecords(data.records);
    }
  }

  function handleModeChange(nextMode: RecordMode) {
    setMode(nextMode);
    if (nextMode === "manual") {
      setManualRange(defaultManualRange());
    }
  }

  function applyQuickDuration(minutes: number) {
    setManualRange((prev) => computeQuickDurationRange(prev.end, minutes));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error("请输入事项内容");
      return;
    }

    if (mode === "manual" && !manualDurationPreview.valid) {
      toast.error(manualDurationPreview.label);
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        mode === "live"
          ? {
              title: cleanTitle,
              tag: tag.trim() || null,
            }
          : {
              title: cleanTitle,
              tag: tag.trim() || null,
              startedAt: manualRange.start,
              endedAt: manualRange.end,
            };

      const res = await fetch("/api/capsules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "保存闪灵胶囊失败");
        return;
      }

      applyServerState(data);
      setTitle("");
      setTag("");
      if (mode === "manual") {
        setManualRange(defaultManualRange());
        toast.success("已保存一条闪灵胶囊");
      } else {
        toast.success(
          activeCapsule ? "已结束上一条并开始新计时" : "已开始计时"
        );
      }
    } catch {
      toast.error("网络请求失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFinishActive() {
    if (!activeCapsule || finishing) return;
    setFinishing(true);
    try {
      const res = await fetch(`/api/capsules/${activeCapsule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "finish" }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "结束计时失败");
        return;
      }
      applyServerState(data);
      toast.success("已封装本次胶囊");
    } catch {
      toast.error("网络请求失败，请稍后重试");
    } finally {
      setFinishing(false);
    }
  }

  async function handleRestart(rec: FlashCapsuleRecord) {
    if (restartingId !== null) return;
    setRestartingId(rec.id);
    try {
      const res = await fetch("/api/capsules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: rec.title,
          tag: rec.tag || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "启动计时失败");
        return;
      }
      applyServerState(data);
      toast.success(`已重新开始「${rec.title}」`);
    } catch {
      toast.error("网络请求失败，请稍后重试");
    } finally {
      setRestartingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingRecord || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/capsules/${deletingRecord.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "删除胶囊记录失败");
        return;
      }
      applyServerState(data);
      setDeletingRecord(null);
      toast.success("已删除该条胶囊记录");
    } catch {
      toast.error("删除请求失败");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex h-[100dvh] w-full flex-col gap-0 overflow-hidden border-l border-border bg-background p-0 sm:max-w-md">
        <SheetHeader className="shrink-0 border-b border-border/80 bg-card/60 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5 pl-4 pr-12 backdrop-blur-sm sm:px-6 sm:py-4">
          <SheetTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
            <span className="flex size-7 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
              <Timer className="size-3.5" />
            </span>
            闪灵胶囊
          </SheetTitle>
          <SheetDescription className="sr-only">闪灵胶囊</SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
          {/* Active live capsule card */}
          {activeCapsule && (
            <motion.div
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
              className="space-y-3 rounded-2xl border border-brand/45 bg-brand-soft/45 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-brand-deep">
                  <span className="size-2 animate-pulse rounded-full bg-brand" />
                  <span>进行中</span>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  开始于 {activeCapsule.started_at.slice(11, 16)}
                </span>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <div className="truncate font-serif text-base font-medium text-foreground">
                    {activeCapsule.title}
                  </div>
                  {activeCapsule.tag && (
                    <Badge
                      variant="secondary"
                      className="rounded-full bg-background/80 px-2 py-0 text-[10px] text-brand-deep"
                    >
                      {activeCapsule.tag}
                    </Badge>
                  )}
                </div>
                <div className="shrink-0 font-mono text-2xl font-medium tracking-tight text-brand-deep tabular-nums">
                  {formatTimerClock(elapsedSec)}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <Button
                  type="button"
                  onClick={() => void handleFinishActive()}
                  disabled={finishing}
                  className="h-9 flex-1 rounded-full"
                >
                  {finishing ? (
                    <>
                      <Spinner className="size-3.5" />
                      封装中...
                    </>
                  ) : (
                    <>
                      <Square className="size-3 fill-current" />
                      结束并封装
                    </>
                  )}
                </Button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeletingRecord(activeCapsule)}
                      aria-label="取消并删除当前胶囊"
                      className="size-9 shrink-0 rounded-full text-muted-foreground hover:bg-background/70 hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>取消并删除</TooltipContent>
                </Tooltip>
              </div>
            </motion.div>
          )}

          {/* Recording form card */}
          <form
            onSubmit={handleSubmit}
            className="space-y-3.5 rounded-2xl border border-border/80 bg-card p-4"
          >
            <Tabs
              value={mode}
              onValueChange={(v) => handleModeChange(v as RecordMode)}
            >
              <TabsList className="grid h-9 w-full grid-cols-2 rounded-xl bg-secondary/75 p-1">
                <TabsTrigger value="live" className="rounded-lg text-xs">
                  即时开始
                </TabsTrigger>
                <TabsTrigger value="manual" className="rounded-lg text-xs">
                  补录一条
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="space-y-1.5">
              <Label htmlFor="capsule-title" className="text-xs">
                事项
              </Label>
              <Input
                id="capsule-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={mode === "live" ? "正在做什么？" : "做了什么？"}
                className="h-9 rounded-xl text-base sm:text-sm"
                maxLength={80}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="capsule-tag" className="text-xs">
                标签（可选）
              </Label>
              <Input
                id="capsule-tag"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="标签（可选）"
                className="h-9 rounded-xl text-base sm:text-sm"
                maxLength={24}
              />
              {historicalTags.length > 0 && (
                <ToggleGroup
                  type="single"
                  spacing={1}
                  value={historicalTags.includes(tag.trim()) ? tag.trim() : ""}
                  onValueChange={(v) => setTag(v)}
                  className="flex flex-wrap justify-start"
                >
                  {historicalTags.map((item) => (
                    <ToggleGroupItem
                      key={item}
                      value={item}
                      variant="outline"
                      size="xs"
                      className="h-6 rounded-full px-2.5 text-[11px] data-[state=on]:border-brand/50 data-[state=on]:bg-brand-soft data-[state=on]:text-brand-deep"
                    >
                      {item}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )}
            </div>

            {mode === "manual" && (
              <div className="space-y-3 pt-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {QUICK_DURATIONS.map((item) => (
                      <Button
                        key={item.minutes}
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => applyQuickDuration(item.minutes)}
                        className="h-6 rounded-full px-2 text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        {item.label}
                      </Button>
                    ))}
                  </div>
                  <span
                    className={cn(
                      "font-mono text-[11px] tabular-nums",
                      manualDurationPreview.invalidOrder
                        ? "text-destructive"
                        : "text-muted-foreground"
                    )}
                  >
                    {manualDurationPreview.label}
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="capsule-start" className="text-xs">
                      开始时间
                    </Label>
                    <Input
                      id="capsule-start"
                      type="datetime-local"
                      value={manualRange.start}
                      onChange={(e) =>
                        setManualRange((prev) => ({
                          ...prev,
                          start: e.target.value,
                        }))
                      }
                      className="h-9 min-w-0 max-w-full rounded-xl text-base tabular-nums sm:text-xs"
                      required
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="capsule-end" className="text-xs">
                      结束时间
                    </Label>
                    <Input
                      id="capsule-end"
                      type="datetime-local"
                      value={manualRange.end}
                      onChange={(e) =>
                        setManualRange((prev) => ({
                          ...prev,
                          end: e.target.value,
                        }))
                      }
                      className="h-9 min-w-0 max-w-full rounded-xl text-base tabular-nums sm:text-xs"
                      required
                    />
                  </div>
                </div>
              </div>
            )}

            <Button
              type="submit"
              disabled={submitting}
              className="h-9 w-full rounded-full"
            >
              {submitting ? (
                <>
                  <Spinner className="size-3.5" />
                  {mode === "live" ? "启动中..." : "保存中..."}
                </>
              ) : mode === "live" ? (
                <>
                  <Play className="size-3.5 fill-current" />
                  {activeCapsule ? "切换并开始" : "开始计时"}
                </>
              ) : (
                <>
                  <Plus className="size-3.5" />
                  保存胶囊
                </>
              )}
            </Button>
          </form>

          <CapsuleTimeline
            todayCount={activeSummary?.todayCount ?? 0}
            todayDurationSec={activeSummary?.todayDurationSec ?? 0}
            historicalTags={historicalTags}
            effectiveFilterTag={effectiveFilterTag}
            onSelectFilterTag={setSelectedFilterTag}
            loading={loading}
            finishedCount={finishedRecords.length}
            groupedRecords={groupedRecords}
            restartingId={restartingId}
            onRestart={(rec) => void handleRestart(rec)}
            onEdit={setEditingRecord}
            onDelete={setDeletingRecord}
          />
        </div>
      </SheetContent>

      <CapsuleEditDialog
        open={open}
        record={editingRecord}
        historicalTags={historicalTags}
        onClose={() => setEditingRecord(null)}
        onSaved={applyServerState}
      />

      <ConfirmDeleteDialog
        open={open && Boolean(deletingRecord)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !deleting) setDeletingRecord(null);
        }}
        title="确认删除这条胶囊记录？"
        description={
          deletingRecord
            ? `即将删除「${deletingRecord.title}」的记录，删除后无法恢复。`
            : "删除后无法恢复。"
        }
        busy={deleting}
        onConfirm={handleConfirmDelete}
      />
    </Sheet>
  );
}
