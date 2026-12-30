"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Check,
  Pencil,
  Play,
  Plus,
  Square,
  Timer,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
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
import { EASE_EDITORIAL } from "@/components/motion-primitives";
import {
  formatChinaDate,
  formatChinaDateTime,
  nowChinaDate,
  parseChinaTimestamp,
  toChinaDateTimeLocal,
} from "@/lib/time";
import {
  formatDurationLabel,
  formatTimerClock,
  useElapsedSeconds,
} from "@/lib/use-capsule-ticker";
import { cn } from "@/lib/utils";
import type { FlashCapsuleRecord, FlashCapsuleSummary } from "@/lib/types";

type RecordMode = "live" | "manual";

const QUICK_DURATIONS: ReadonlyArray<{ label: string; minutes: number }> = [
  { label: "15分", minutes: 15 },
  { label: "30分", minutes: 30 },
  { label: "1小时", minutes: 60 },
  { label: "2小时", minutes: 120 },
];

function getYesterdayDateStr(todayStr: string): string {
  const [y, m, d] = todayStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return formatChinaDate(dt);
}

function formatDayLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return "今天";
  if (dateStr === getYesterdayDateStr(todayStr)) return "昨天";
  return dateStr;
}

function formatTimeRange(startedAt: string, endedAt: string | null): string {
  if (!endedAt) return `开始于 ${startedAt.slice(11, 16)}`;
  const startDay = startedAt.slice(0, 10);
  const endDay = endedAt.slice(0, 10);
  if (startDay === endDay) {
    return `${startedAt.slice(11, 16)} – ${endedAt.slice(11, 16)}`;
  }
  return `${formatChinaDateTime(startedAt, { includeYear: false })} – ${formatChinaDateTime(endedAt, { includeYear: false })}`;
}

function defaultManualRange(): { start: string; end: string } {
  const now = new Date();
  const halfHourAgo = new Date(now.getTime() - 30 * 60 * 1000);
  return {
    start: toChinaDateTimeLocal(halfHourAgo),
    end: toChinaDateTimeLocal(now),
  };
}

function computeQuickDurationRange(
  manualEnd: string,
  minutes: number
): { start: string; end: string } {
  const endIso = parseChinaTimestamp(manualEnd);
  const endMs = endIso ? Date.parse(endIso) : new Date().getTime();
  const endDate = new Date(endMs);
  const startDate = new Date(endMs - minutes * 60 * 1000);
  return {
    start: toChinaDateTimeLocal(startDate),
    end: toChinaDateTimeLocal(endDate),
  };
}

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
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<RecordMode>("live");
  const [title, setTitle] = useState("");
  const [tag, setTag] = useState("");
  const [manualStart, setManualStart] = useState(() => defaultManualRange().start);
  const [manualEnd, setManualEnd] = useState(() => defaultManualRange().end);

  const [selectedFilterTag, setSelectedFilterTag] = useState<string | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [restartingId, setRestartingId] = useState<number | null>(null);

  const [editingRecord, setEditingRecord] = useState<FlashCapsuleRecord | null>(
    null
  );
  const [editTitle, setEditTitle] = useState("");
  const [editTag, setEditTag] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingRecord, setDeletingRecord] =
    useState<FlashCapsuleRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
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

  const groupedRecords = useMemo(() => {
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
    const startIso = parseChinaTimestamp(manualStart);
    const endIso = parseChinaTimestamp(manualEnd);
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
  }, [manualStart, manualEnd]);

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
      const next = defaultManualRange();
      setManualStart(next.start);
      setManualEnd(next.end);
    }
  }

  function applyQuickDuration(minutes: number) {
    const next = computeQuickDurationRange(manualEnd, minutes);
    setManualEnd(next.end);
    setManualStart(next.start);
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
              startedAt: manualStart,
              endedAt: manualEnd,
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
        const next = defaultManualRange();
        setManualStart(next.start);
        setManualEnd(next.end);
        toast.success("已保存一条闪灵胶囊");
      } else {
        toast.success(activeCapsule ? "已结束上一条并开始新计时" : "已开始计时");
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

  function openEditDialog(rec: FlashCapsuleRecord) {
    setEditingRecord(rec);
    setEditTitle(rec.title);
    setEditTag(rec.tag ?? "");
    setEditStart(toChinaDateTimeLocal(rec.started_at));
    setEditEnd(rec.ended_at ? toChinaDateTimeLocal(rec.ended_at) : "");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRecord || savingEdit) return;
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      toast.error("事项内容不能为空");
      return;
    }

    const startIso = parseChinaTimestamp(editStart);
    if (!startIso) {
      toast.error("开始时间格式有误");
      return;
    }

    let endIso: string | null = null;
    if (editEnd.trim()) {
      const parsedEnd = parseChinaTimestamp(editEnd);
      if (!parsedEnd) {
        toast.error("结束时间格式有误");
        return;
      }
      if (Date.parse(parsedEnd) < Date.parse(startIso)) {
        toast.error("结束时间不能早于开始时间");
        return;
      }
      endIso = parsedEnd;
    }

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/capsules/${editingRecord.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: cleanTitle,
          tag: editTag.trim() || null,
          startedAt: editStart,
          endedAt: endIso ? editEnd : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "更新胶囊失败");
        return;
      }
      applyServerState(data);
      setEditingRecord(null);
      toast.success("已更新胶囊记录");
    } catch {
      toast.error("网络请求失败，请稍后重试");
    } finally {
      setSavingEdit(false);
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

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="capsule-start" className="text-xs">
                      开始时间
                    </Label>
                    <Input
                      id="capsule-start"
                      type="datetime-local"
                      value={manualStart}
                      onChange={(e) => setManualStart(e.target.value)}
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
                      value={manualEnd}
                      onChange={(e) => setManualEnd(e.target.value)}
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

          {/* Timeline section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif text-sm font-medium text-foreground">
                胶囊记录
              </h3>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                今日 {activeSummary?.todayCount ?? 0} 条 ·{" "}
                {activeSummary?.todayDurationSec
                  ? formatDurationLabel(activeSummary.todayDurationSec)
                  : "0分钟"}
              </span>
            </div>

            {historicalTags.length > 0 && (
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedFilterTag(null)}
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
                      onClick={() =>
                        setSelectedFilterTag(selected ? null : item)
                      }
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

            {loading && finishedRecords.length === 0 ? (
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
                                  onClick={() => void handleRestart(rec)}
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
                                  onClick={() => openEditDialog(rec)}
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
                                  onClick={() => setDeletingRecord(rec)}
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
        </div>
      </SheetContent>

      {/* Edit Dialog */}
      <Dialog
        open={Boolean(editingRecord)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !savingEdit) setEditingRecord(null);
        }}
      >
        <DialogContent className="rounded-2xl border-border bg-card max-sm:top-auto max-sm:right-0 max-sm:bottom-0 max-sm:left-0 max-sm:max-h-[85dvh] max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:overflow-y-auto max-sm:rounded-t-3xl max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-w-md">
          <div
            aria-hidden="true"
            className="mx-auto -mt-2 mb-1 h-1 w-10 rounded-full bg-border sm:hidden"
          />
          <DialogHeader className="text-left">
            <DialogTitle className="font-serif font-medium">
              编辑胶囊记录
            </DialogTitle>
            <DialogDescription className="sr-only">
              编辑胶囊记录
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-capsule-title" className="text-xs">
                事项
              </Label>
              <Input
                id="edit-capsule-title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="h-9 rounded-xl text-base sm:text-sm"
                maxLength={80}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-capsule-tag" className="text-xs">
                标签（可选）
              </Label>
              <Input
                id="edit-capsule-tag"
                value={editTag}
                onChange={(e) => setEditTag(e.target.value)}
                placeholder="留空则无标签"
                className="h-9 rounded-xl text-base sm:text-sm"
                maxLength={24}
              />
              {historicalTags.length > 0 && (
                <ToggleGroup
                  type="single"
                  spacing={1}
                  value={
                    historicalTags.includes(editTag.trim())
                      ? editTag.trim()
                      : ""
                  }
                  onValueChange={(v) => setEditTag(v)}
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="edit-capsule-start" className="text-xs">
                  开始时间
                </Label>
                <Input
                  id="edit-capsule-start"
                  type="datetime-local"
                  value={editStart}
                  onChange={(e) => setEditStart(e.target.value)}
                  className="h-9 min-w-0 max-w-full rounded-xl text-base tabular-nums sm:text-xs"
                  required
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="edit-capsule-end" className="text-xs">
                  结束时间
                </Label>
                <Input
                  id="edit-capsule-end"
                  type="datetime-local"
                  value={editEnd}
                  onChange={(e) => setEditEnd(e.target.value)}
                  className="h-9 min-w-0 max-w-full rounded-xl text-base tabular-nums sm:text-xs"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingEdit}
                onClick={() => setEditingRecord(null)}
              >
                取消
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? (
                  <>
                    <Spinner className="size-3.5" />
                    保存中...
                  </>
                ) : (
                  <>
                    <Check className="size-3.5" />
                    保存修改
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={Boolean(deletingRecord)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !deleting) setDeletingRecord(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除这条胶囊记录？</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingRecord
                ? `即将删除「${deletingRecord.title}」的记录，删除后无法恢复。`
                : "删除后无法恢复。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
            >
              {deleting ? (
                <>
                  <Spinner className="size-3.5" />
                  删除中...
                </>
              ) : (
                "确认删除"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}
