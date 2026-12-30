export const CHINA_TIMEZONE = "Asia/Shanghai";

const SQLITE_LOCAL_DATETIME_RE = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})(?::(\d{2}))?$/;

const chinaPartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CHINA_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/**
 * Format a Date or timestamp string into Beijing Time (UTC+8) ISO-8601 (`YYYY-MM-DDTHH:mm:ss+08:00`).
 * - When `d` is `undefined`, defaults to current time.
 * - When `d` is `null` or `""`, returns `""`.
 * - Naive SQLite `datetime('now', '+8 hours')` strings (`YYYY-MM-DD HH:mm[:ss]`) are treated as already in Beijing Time.
 */
export function formatChinaIso(d?: Date | string | null): string {
  if (d === null) return "";
  if (typeof d === "string") {
    const trimmed = d.trim();
    if (!trimmed) return "";
    const sqliteMatch = SQLITE_LOCAL_DATETIME_RE.exec(trimmed);
    if (sqliteMatch) {
      const [, datePart, hmPart, secPart] = sqliteMatch;
      return `${datePart}T${hmPart}:${secPart ?? "00"}+08:00`;
    }
  }

  const dt = d === undefined ? new Date() : d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) {
    return typeof d === "string" ? d : "";
  }

  const parts = chinaPartsFormatter.formatToParts(dt);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = get("hour") === "24" ? "00" : get("hour");
  const minute = get("minute");
  const second = get("second");

  return `${year}-${month}-${day}T${hour}:${minute}:${second}+08:00`;
}

/**
 * Format a Date or timestamp string into a Beijing Time date (`YYYY-MM-DD`).
 */
export function formatChinaDate(d?: Date | string | null): string {
  const iso = formatChinaIso(d);
  return iso ? iso.slice(0, 10) : "";
}

/**
 * Format a Date or timestamp string into readable Beijing Time (`YYYY-MM-DD HH:mm` or `MM-DD HH:mm`).
 */
export function formatChinaDateTime(
  d?: Date | string | null,
  opts?: { includeYear?: boolean; includeSeconds?: boolean }
): string {
  const iso = formatChinaIso(d);
  if (!iso || iso.length < 16) return "";
  const includeYear = opts?.includeYear ?? true;
  const includeSeconds = opts?.includeSeconds ?? false;
  const datePart = includeYear ? iso.slice(0, 10) : iso.slice(5, 10);
  const timePart = includeSeconds ? iso.slice(11, 19) : iso.slice(11, 16);
  return `${datePart} ${timePart}`;
}

export function nowChinaIso(): string {
  return formatChinaIso(new Date());
}

export function nowChinaDate(): string {
  return formatChinaDate(new Date());
}

/**
 * Current Beijing Time clock (`HH:mm:ss`).
 */
export function nowChinaTime(): string {
  return nowChinaIso().slice(11, 19);
}

/**
 * Shift a `YYYY-MM-DD` date string by `deltaDays` calendar days using UTC math
 * to avoid local timezone drift. Returns `""` if input is invalid.
 */
export function shiftDateStr(dateStr: string, deltaDays: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !Number.isFinite(deltaDays)) {
    return "";
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return Number.isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
}

/**
 * Signed calendar-day difference (`toDate - fromDate`) for `YYYY-MM-DD` strings.
 */
export function diffCalendarDays(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split("-").map(Number);
  const [ty, tm, td] = toDate.split("-").map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86400000);
}

const CHINA_INPUT_TS_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:([+-]\d{2}:\d{2}|Z|z))?$/;

/**
 * Parse a timestamp string into canonical Beijing Time ISO-8601 (`YYYY-MM-DDTHH:mm:ss+08:00`).
 * - Strings with an explicit timezone offset (`Z`/`±HH:MM`) are converted to Beijing Time.
 * - Naive strings (e.g. from `<input type="datetime-local">`) are interpreted directly as Beijing Time.
 * Returns `null` if invalid.
 */
export function parseChinaTimestamp(input: string): string | null {
  const trimmed = input.trim();
  const match = CHINA_INPUT_TS_RE.exec(trimmed);
  if (!match) return null;

  const [, yearStr, monthStr, dayStr, hourStr, minStr, secStr, tz] = match;
  if (tz) {
    const parsed = Date.parse(trimmed);
    if (!Number.isFinite(parsed)) return null;
    const iso = formatChinaIso(new Date(parsed));
    return iso || null;
  }

  const y = Number(yearStr);
  const m = Number(monthStr);
  const d = Number(dayStr);
  const hh = Number(hourStr);
  const mm = Number(minStr);
  const ss = Number(secStr ?? "0");

  if (m < 1 || m > 12 || hh > 23 || mm > 59 || ss > 59) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }

  return `${yearStr}-${monthStr}-${dayStr}T${hourStr}:${minStr}:${secStr ?? "00"}+08:00`;
}

/**
 * Format a Date or timestamp string for `<input type="datetime-local">` in Beijing Time (`YYYY-MM-DDTHH:mm`).
 */
export function toChinaDateTimeLocal(d?: Date | string | null): string {
  const iso = formatChinaIso(d);
  return iso ? iso.slice(0, 16) : "";
}
