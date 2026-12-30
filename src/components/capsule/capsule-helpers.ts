import {
  formatChinaDateTime,
  parseChinaTimestamp,
  shiftDateStr,
  toChinaDateTimeLocal,
} from "@/lib/time";

export const QUICK_DURATIONS: ReadonlyArray<{ label: string; minutes: number }> = [
  { label: "15分", minutes: 15 },
  { label: "30分", minutes: 30 },
  { label: "1小时", minutes: 60 },
  { label: "2小时", minutes: 120 },
];

export function formatDayLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return "今天";
  if (dateStr === shiftDateStr(todayStr, -1)) return "昨天";
  return dateStr;
}

export function formatTimeRange(
  startedAt: string,
  endedAt: string | null
): string {
  if (!endedAt) return `开始于 ${startedAt.slice(11, 16)}`;
  const startDay = startedAt.slice(0, 10);
  const endDay = endedAt.slice(0, 10);
  if (startDay === endDay) {
    return `${startedAt.slice(11, 16)} – ${endedAt.slice(11, 16)}`;
  }
  return `${formatChinaDateTime(startedAt, { includeYear: false })} – ${formatChinaDateTime(endedAt, { includeYear: false })}`;
}

export function defaultManualRange(): { start: string; end: string } {
  const now = new Date();
  const halfHourAgo = new Date(now.getTime() - 30 * 60 * 1000);
  return {
    start: toChinaDateTimeLocal(halfHourAgo),
    end: toChinaDateTimeLocal(now),
  };
}

export function computeQuickDurationRange(
  manualEnd: string,
  minutes: number
): { start: string; end: string } {
  const endIso = parseChinaTimestamp(manualEnd);
  const endMs = endIso ? Date.parse(endIso) : Date.now();
  const endDate = new Date(endMs);
  const startDate = new Date(endMs - minutes * 60 * 1000);
  return {
    start: toChinaDateTimeLocal(startDate),
    end: toChinaDateTimeLocal(endDate),
  };
}
