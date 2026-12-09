"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Calendar,
  Check,
  Loader2,
  PawPrint,
  Plus,
  Scale,
  Trash2,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { EASE_EDITORIAL, SPRING_PILL } from "@/components/motion-primitives";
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
          <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-medium text-brand-deep">
            {track.status === "overdue" ? "待驱虫" : "即将到期"}
          </span>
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
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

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
    setError(null);
    setSavedNotice(false);
    setSubmitting(true);

    try {
      const parsedWeight = weightKg.trim() ? Number(weightKg.trim()) : null;
      if (parsedWeight !== null && Number.isNaN(parsedWeight)) {
        setError("体重请输入有效数字");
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
        setError(data.error || "保存驱虫记录失败");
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
      window.setTimeout(() => setSavedNotice(false), 2000);
    } catch {
      setError("网络请求失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/pet/deworming/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "删除记录失败");
        return;
      }
      if (data.summary) {
        setSummary(data.summary);
        onSummaryChange(data.summary);
      }
      if (Array.isArray(data.records)) {
        setRecords(data.records);
      }
      setConfirmDeleteId(null);
    } catch {
      setError("删除请求失败");
    } finally {
      setDeletingId(null);
    }
  }

  const activeSummary = summary ?? initialSummary;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex h-[100dvh] w-full flex-col gap-0 overflow-hidden border-l border-border bg-background p-0 sm:max-w-md">
        <SheetHeader className="shrink-0 border-b border-border/80 bg-card/60 px-6 py-4 backdrop-blur-sm">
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

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-6 py-5">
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
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-secondary/75 p-1">
              {TYPE_OPTIONS.map((opt) => {
                const active = dewormType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectType(opt.value)}
                    className={`relative cursor-pointer rounded-lg py-1.5 text-xs transition-colors ${
                      active
                        ? "font-medium text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="pet-deworm-type-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-lg bg-card shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Brand presets + input */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="pet-brand" className="text-xs">
                  驱虫药品
                </Label>
                <div className="flex flex-wrap gap-1">
                  {BRAND_PRESETS[dewormType].map((preset) => {
                    const selected = brand.trim() === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setBrand(selected ? "" : preset)}
                        className={`cursor-pointer rounded-full border px-2 py-0.5 text-[11px] transition-colors ${
                          selected
                            ? "border-brand/50 bg-brand-soft text-brand-deep"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Input
                id="pet-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="如大宠爱、博来恩、海乐妙（可选）"
                className="h-9 rounded-xl text-sm"
                maxLength={60}
              />
            </div>

            {/* Date & cycle */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pet-date" className="text-xs">
                  驱虫日期
                </Label>
                <Input
                  id="pet-date"
                  type="date"
                  value={dewormDate}
                  onChange={(e) => setDewormDate(e.target.value)}
                  className="h-9 rounded-xl text-xs tabular-nums"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pet-cycle" className="text-xs">
                    周期（天）
                  </Label>
                  <div className="flex gap-1">
                    {CYCLE_PRESETS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setCycleDays(d)}
                        className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] transition-colors ${
                          cycleDays === d
                            ? "bg-brand-soft font-medium text-brand-deep"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  id="pet-cycle"
                  type="number"
                  min={7}
                  max={365}
                  value={cycleDays}
                  onChange={(e) =>
                    setCycleDays(Math.max(7, Math.min(365, Number(e.target.value) || 30)))
                  }
                  className="h-9 rounded-xl text-xs tabular-nums"
                  required
                />
              </div>
            </div>

            {/* Optional weight & note */}
            <div className="grid grid-cols-[108px_1fr] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pet-weight" className="text-xs">
                  体重 (kg)
                </Label>
                <Input
                  id="pet-weight"
                  type="number"
                  step="0.1"
                  min={0.5}
                  max={30}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="可选"
                  className="h-9 rounded-xl text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pet-note" className="text-xs">
                  备注
                </Label>
                <Input
                  id="pet-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="如滴药部位、精神状态（可选）"
                  className="h-9 rounded-xl text-xs"
                  maxLength={200}
                />
              </div>
            </div>

            <AnimatePresence initial={false}>
              {error && (
                <motion.div
                  key={error}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
                >
                  <Alert variant="destructive" className="py-2">
                    <AlertDescription className="text-xs">{error}</AlertDescription>
                  </Alert>
                </motion.div>
              )}
            </AnimatePresence>

            <Button
              type="submit"
              disabled={submitting}
              className="h-9 w-full rounded-full"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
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
                <Loader2 className="size-3.5 animate-spin" />
                加载记录中...
              </div>
            ) : records.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/80 bg-card/50 px-4 py-8 text-center text-xs text-muted-foreground">
                还没有妞妞的驱虫记录，在上方表单打个卡吧 🐾
              </div>
            ) : (
              <div className="space-y-2.5">
                {records.map((rec) => {
                  const confirming = confirmDeleteId === rec.id;
                  const deleting = deletingId === rec.id;
                  return (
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

                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => handleDelete(rec.id)}
                        onBlur={() => {
                          if (confirming) setConfirmDeleteId(null);
                        }}
                        className={`shrink-0 cursor-pointer rounded-lg px-2 py-1 text-[11px] transition-colors ${
                          confirming
                            ? "bg-destructive text-destructive-foreground"
                            : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        }`}
                        title={confirming ? "再次点击确认删除" : "删除该条记录"}
                      >
                        {deleting ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : confirming ? (
                          "确认"
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
