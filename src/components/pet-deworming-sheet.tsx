"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Calendar,
  Check,
  PawPrint,
  Plus,
  Scale,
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
import { DatePicker } from "@/components/ui/date-picker";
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
import { nowChinaDate } from "@/lib/time";
import type {
  PetDewormingRecord,
  PetDewormingSummary,
  PetDewormingTrackStatus,
  PetDewormingType,
} from "@/lib/types";

const TYPE_OPTIONS: ReadonlyArray<{
  value: PetDewormingType;
  label: string;
  defaultCycle: number;
}> = [
  { value: "both", label: "内外同驱", defaultCycle: 30 },
  { value: "external", label: "仅体外", defaultCycle: 30 },
  { value: "internal", label: "仅体内", defaultCycle: 90 },
];

const BRAND_PRESETS: Record<PetDewormingType, string[]> = {
  both: ["大宠爱", "博来恩", "爱沃克"],
  external: ["福来恩", "大宠爱", "爱沃克"],
  internal: ["海乐妙", "拜宠清", "犬心保"],
};

const CYCLE_PRESETS = [30, 60, 90];

function addCalendarDays(dateStr: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !Number.isFinite(days)) {
    return "--";
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return Number.isNaN(dt.getTime()) ? "--" : dt.toISOString().slice(0, 10);
}

function getTypeLabel(t: PetDewormingType): string {
  if (t === "external") return "体外驱虫";
  if (t === "internal") return "体内驱虫";
  return "内外同驱";
}

function TrackCard({
  title,
  track,
}: {
  title: string;
  track: PetDewormingTrackStatus;
}) {
  const isUrgent = track.status === "due_soon" || track.status === "overdue";

  let statusText = "暂未记录";
  if (track.status === "overdue" && track.daysRemaining !== null) {
    statusText = `已超期 ${Math.abs(track.daysRemaining)} 天`;
  } else if (track.daysRemaining === 0) {
    statusText = "就是今天";
  } else if (track.daysRemaining !== null) {
    statusText = `还有 ${track.daysRemaining} 天`;
  }

  return (
    <div
      className={`rounded-2xl border p-3.5 transition-colors ${
        isUrgent
          ? "border-brand/45 bg-brand-soft/45"
          : "border-border/80 bg-card"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{title}</span>
        {isUrgent && (
          <Badge
            variant="secondary"
            size="sm"
            className="h-5 bg-brand/15 px-2 text-[10px] text-brand-deep"
          >
            {track.status === "overdue" ? "待驱虫" : "即将到期"}
          </Badge>
        )}
      </div>
      <div
        className={`mt-1.5 font-serif text-xl font-medium tracking-tight tabular-nums ${
          track.status === "none"
            ? "text-muted-foreground"
            : isUrgent
              ? "text-brand-deep"
              : "text-sage"
        }`}
      >
        {statusText}
      </div>
      <div className="mt-2 space-y-0.5 text-[11px] text-muted-foreground tabular-nums">
        <div>
          下次：{track.nextDueDate ?? "--"}
        </div>
        <div className="truncate">
          上次：
          {track.latest
            ? `${track.latest.deworm_date}${track.latest.brand ? ` · ${track.latest.brand}` : ""}`
            : "--"}
        </div>
      </div>
    </div>
  );
}

interface PetDewormingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSummary: PetDewormingSummary | null;
  onSummaryChange: (summary: PetDewormingSummary) => void;
}

export function PetDewormingSheet({
  open,
  onOpenChange,
  initialSummary,
  onSummaryChange,
}: PetDewormingSheetProps) {
  const [summary, setSummary] = useState<PetDewormingSummary | null>(
    initialSummary
  );
  const [records, setRecords] = useState<PetDewormingRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const [dewormType, setDewormType] = useState<PetDewormingType>("both");
  const [brand, setBrand] = useState("");
  const [dewormDate, setDewormDate] = useState(() => nowChinaDate());
  const [cycleDays, setCycleDays] = useState(30);
  const [weightKg, setWeightKg] = useState("");
  const [note, setNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [deletingRecord, setDeletingRecord] =
    useState<PetDewormingRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/pet/deworming")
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

  const previewNextDate = useMemo(
    () => addCalendarDays(dewormDate, cycleDays),
    [dewormDate, cycleDays]
  );

  function handleSelectType(nextType: PetDewormingType) {
    setDewormType(nextType);
    const matched = TYPE_OPTIONS.find((item) => item.value === nextType);
    if (matched) {
      setCycleDays(matched.defaultCycle);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSavedNotice(false);
    setSubmitting(true);

    try {
      const parsedWeight = weightKg.trim() ? Number(weightKg.trim()) : null;
      if (parsedWeight !== null && Number.isNaN(parsedWeight)) {
        toast.error("体重请输入有效数字");
        setSubmitting(false);
        return;
      }

      const res = await fetch("/api/pet/deworming", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dewormType,
          brand: brand.trim() || null,
          dewormDate,
          cycleDays: Number(cycleDays),
          weightKg: parsedWeight,
          note: note.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "保存驱虫记录失败");
        return;
      }

      if (data.summary) {
        setSummary(data.summary);
        onSummaryChange(data.summary);
      }
      if (Array.isArray(data.records)) {
        setRecords(data.records);
      }

      setBrand("");
      setWeightKg("");
      setNote("");
      setSavedNotice(true);
      toast.success("已记录妞妞本次驱虫");
      window.setTimeout(() => setSavedNotice(false), 2000);
    } catch {
      toast.error("网络请求失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingRecord || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/pet/deworming/${deletingRecord.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "删除记录失败");
        return;
      }
      if (data.summary) {
        setSummary(data.summary);
        onSummaryChange(data.summary);
      }
      if (Array.isArray(data.records)) {
        setRecords(data.records);
      }
      setDeletingRecord(null);
      toast.success("已删除该条驱虫记录");
    } catch {
      toast.error("删除请求失败");
    } finally {
      setDeleting(false);
    }
  }

  const activeSummary = summary ?? initialSummary;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex h-[100dvh] w-full flex-col gap-0 overflow-hidden border-l border-border bg-background p-0 sm:max-w-md">
        <SheetHeader className="shrink-0 border-b border-border/80 bg-card/60 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5 pl-4 pr-12 backdrop-blur-sm sm:px-6 sm:py-4">
          <SheetTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
            <span className="flex size-7 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
              <PawPrint className="size-3.5" />
            </span>
            妞妞 · 驱虫记录
          </SheetTitle>
          <SheetDescription className="sr-only">
            妞妞驱虫记录
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
          {/* Dual-track countdown cards */}
          <div className="grid grid-cols-2 gap-3">
            <TrackCard
              title="体外 / 内外同驱"
              track={
                activeSummary?.external ?? {
                  latest: null,
                  nextDueDate: null,
                  daysRemaining: null,
                  status: "none",
                }
              }
            />
            <TrackCard
              title="体内驱虫"
              track={
                activeSummary?.internal ?? {
                  latest: null,
                  nextDueDate: null,
                  daysRemaining: null,
                  status: "none",
                }
              }
            />
          </div>

          {/* Quick check-in form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-border/80 bg-card p-4"
          >
            <div className="flex items-center justify-between">
              <span className="font-serif text-sm font-medium text-foreground">
                打卡新记录
              </span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                下次预计 {previewNextDate}
              </span>
            </div>

            {/* Type segmented control */}
            <Tabs
              value={dewormType}
              onValueChange={(v) => handleSelectType(v as PetDewormingType)}
            >
              <TabsList className="grid h-9 w-full grid-cols-3 rounded-xl bg-secondary/75 p-1">
                {TYPE_OPTIONS.map((opt) => (
                  <TabsTrigger
                    key={opt.value}
                    value={opt.value}
                    className="rounded-lg text-xs"
                  >
                    {opt.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            {/* Brand presets + input */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="pet-brand" className="text-xs">
                  驱虫药品
                </Label>
                <ToggleGroup
                  type="single"
                  spacing={1}
                  value={
                    BRAND_PRESETS[dewormType].includes(brand.trim())
                      ? brand.trim()
                      : ""
                  }
                  onValueChange={setBrand}
                  className="flex flex-wrap"
                >
                  {BRAND_PRESETS[dewormType].map((preset) => (
                    <ToggleGroupItem
                      key={preset}
                      value={preset}
                      variant="outline"
                      size="xs"
                      className="h-6 rounded-full px-2 text-[11px] data-[state=on]:border-brand/50 data-[state=on]:bg-brand-soft data-[state=on]:text-brand-deep"
                    >
                      {preset}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
              <Input
                id="pet-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="如大宠爱、博来恩、海乐妙（可选）"
                className="h-9 rounded-xl text-base sm:text-sm"
                maxLength={60}
              />
            </div>

            {/* Date & weight */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pet-date" className="text-xs">
                  驱虫日期
                </Label>
                <DatePicker
                  id="pet-date"
                  value={dewormDate}
                  onChange={(v) => {
                    if (v) setDewormDate(v);
                  }}
                  placeholder="选择驱虫日期"
                  ariaLabel="驱虫日期"
                  className="rounded-xl text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pet-weight" className="text-xs">
                  体重 (kg)
                </Label>
                <Input
                  id="pet-weight"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min={0.5}
                  max={30}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="可选"
                  className="h-9 rounded-xl text-base tabular-nums sm:text-xs"
                />
              </div>
            </div>

            {/* Cycle */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="pet-cycle" className="text-xs">
                  周期（天）
                </Label>
                <ToggleGroup
                  type="single"
                  spacing={1}
                  value={
                    CYCLE_PRESETS.includes(cycleDays) ? String(cycleDays) : ""
                  }
                  onValueChange={(v) => {
                    if (v) setCycleDays(Number(v));
                  }}
                >
                  {CYCLE_PRESETS.map((d) => (
                    <ToggleGroupItem
                      key={d}
                      value={String(d)}
                      size="xs"
                      className="h-5 min-w-0 rounded px-1.5 text-[10px] data-[state=on]:bg-brand-soft data-[state=on]:font-medium data-[state=on]:text-brand-deep"
                    >
                      {d}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
              <Input
                id="pet-cycle"
                type="number"
                inputMode="numeric"
                min={7}
                max={365}
                value={cycleDays}
                onChange={(e) =>
                  setCycleDays(Math.max(7, Math.min(365, Number(e.target.value) || 30)))
                }
                className="h-9 rounded-xl text-base tabular-nums sm:text-xs"
                required
              />
            </div>

            {/* Optional note */}
            <div className="space-y-1.5">
              <Label htmlFor="pet-note" className="text-xs">
                备注
              </Label>
              <Input
                id="pet-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="如滴药部位、精神状态（可选）"
                className="h-9 rounded-xl text-base sm:text-xs"
                maxLength={200}
              />
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="h-9 w-full rounded-full"
            >
              {submitting ? (
                <>
                  <Spinner className="size-3.5" />
                  保存中...
                </>
              ) : savedNotice ? (
                <>
                  <Check className="size-3.5" />
                  已记录本次驱虫
                </>
              ) : (
                <>
                  <Plus className="size-3.5" />
                  记录本次驱虫
                </>
              )}
            </Button>
          </form>

          {/* Timeline history */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-sm font-medium text-foreground">
                历史记录
              </h3>
              <span className="text-xs text-muted-foreground tabular-nums">
                共 {records.length} 条
              </span>
            </div>

            {loading && records.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                <Spinner className="size-3.5" />
                加载记录中...
              </div>
            ) : records.length === 0 ? (
              <Empty className="bg-card/50 py-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <PawPrint />
                  </EmptyMedia>
                  <EmptyTitle className="text-sm">
                    还没有妞妞的驱虫记录
                  </EmptyTitle>
                  <EmptyDescription className="text-xs">
                    在上方表单打个卡吧
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="space-y-2.5">
                {records.map((rec) => (
                    <motion.div
                      key={rec.id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
                      className="flex items-start justify-between gap-3 rounded-xl border border-border/80 bg-card px-3.5 py-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground tabular-nums">
                            <Calendar className="size-3 text-muted-foreground" />
                            {rec.deworm_date}
                          </span>
                          <Badge
                            variant="secondary"
                            className="rounded-full px-2 py-0 text-[10px]"
                          >
                            {getTypeLabel(rec.deworm_type)}
                          </Badge>
                          {rec.brand && (
                            <span className="text-xs font-medium text-brand-deep">
                              {rec.brand}
                            </span>
                          )}
                          {rec.weight_kg !== null && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground tabular-nums">
                              <Scale className="size-2.5" />
                              {rec.weight_kg} kg
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          周期 {rec.cycle_days} 天 · 下次 {rec.next_due_date}
                        </p>
                        {rec.note && (
                          <p className="text-xs text-foreground/80 break-words">
                            {rec.note}
                          </p>
                        )}
                      </div>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setDeletingRecord(rec)}
                            className="shrink-0 rounded-full text-muted-foreground hover:text-destructive"
                            aria-label="删除该条记录"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>删除记录</TooltipContent>
                      </Tooltip>
                    </motion.div>
                ))}
              </div>
            )}
          </div>
        </div>
      </SheetContent>

      <AlertDialog
        open={Boolean(deletingRecord)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !deleting) setDeletingRecord(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除这条驱虫记录？</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingRecord
                ? `即将删除 ${deletingRecord.deworm_date} 的「${getTypeLabel(deletingRecord.deworm_type)}${deletingRecord.brand ? ` · ${deletingRecord.brand}` : ""}」记录，删除后无法恢复。`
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
