"use client";

import * as React from "react";
import { Calendar as CalendarIcon } from "lucide-react";
import type { DateRange, Matcher } from "react-day-picker";
import { zhCN } from "react-day-picker/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { nowChinaDate } from "@/lib/time";
import { cn } from "@/lib/utils";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseLocalDate(dateStr?: string): Date | undefined {
  if (!dateStr) return undefined;
  const match = DATE_RE.exec(dateStr.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return undefined;
  }
  return dt;
}

function formatLocalDate(dt: Date): string {
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  clearable?: boolean;
  minDate?: string;
  maxDate?: string;
  id?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  align?: "start" | "center" | "end";
}

export function DatePicker({
  value,
  onChange,
  placeholder = "选择日期",
  clearable = false,
  minDate,
  maxDate,
  id,
  ariaLabel,
  disabled = false,
  className,
  align = "start",
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);

  const selectedDate = parseLocalDate(value);
  const todayStr = nowChinaDate();
  const todayDate = parseLocalDate(todayStr);
  const minParsed = parseLocalDate(minDate);
  const maxParsed = parseLocalDate(maxDate);

  const disabledMatchers: Matcher[] = [];
  if (minParsed) disabledMatchers.push({ before: minParsed });
  if (maxParsed) disabledMatchers.push({ after: maxParsed });

  const todayOutOfBounds =
    (minDate ? todayStr < minDate : false) ||
    (maxDate ? todayStr > maxDate : false);

  const dropdownStartMonth = new Date(2015, 0);
  const dropdownEndMonth = new Date(
    (todayDate?.getFullYear() ?? 2026) + 5,
    11
  );

  function handleSelect(day: Date | undefined) {
    if (!day) {
      if (clearable) {
        onChange("");
        setOpen(false);
      }
      return;
    }
    onChange(formatLocalDate(day));
    setOpen(false);
  }

  function handleSelectToday() {
    if (todayOutOfBounds) return;
    onChange(todayStr);
    setOpen(false);
  }

  function handleClear() {
    onChange("");
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={ariaLabel}
          className={cn(
            "h-9 w-full justify-start gap-2 rounded-lg border-input bg-card px-3 text-left text-sm font-normal tabular-nums hover:bg-card hover:border-foreground/30",
            !value && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{value || placeholder}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        collisionPadding={12}
        className="z-[60] w-auto overflow-hidden p-0"
      >
        <Calendar
          mode="single"
          selected={selectedDate}
          onSelect={handleSelect}
          defaultMonth={selectedDate ?? todayDate}
          today={todayDate}
          locale={zhCN}
          weekStartsOn={1}
          captionLayout="dropdown"
          startMonth={dropdownStartMonth}
          endMonth={dropdownEndMonth}
          formatters={{
            formatMonthDropdown: (date) => `${date.getMonth() + 1}月`,
          }}
          disabled={disabledMatchers.length > 0 ? disabledMatchers : undefined}
        />
        <div className="flex items-center justify-between border-t border-border/70 px-3 py-2">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={todayOutOfBounds}
            onClick={handleSelectToday}
            className="rounded-full text-brand-deep hover:bg-brand-soft/60 hover:text-brand-deep"
          >
            今天
          </Button>
          {clearable && value ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleClear}
              className="rounded-full text-muted-foreground"
            >
              清除
            </Button>
          ) : (
            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
              {value || "未选择"}
            </span>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  onChange: (range: { startDate: string; endDate: string }) => void;
  placeholder?: string;
  clearable?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  align?: "start" | "center" | "end";
}

export function DateRangePicker({
  startDate,
  endDate,
  onChange,
  placeholder = "选择日期范围",
  clearable = true,
  ariaLabel = "日期范围",
  disabled = false,
  className,
  align = "end",
}: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false);

  const todayStr = nowChinaDate();
  const todayDate = parseLocalDate(todayStr);
  const fromDate = parseLocalDate(startDate) ?? parseLocalDate(endDate);
  const toDate = parseLocalDate(endDate);
  const selectedRange: DateRange | undefined = fromDate
    ? { from: fromDate, to: toDate }
    : undefined;

  const dropdownStartMonth = new Date(2015, 0);
  const dropdownEndMonth = new Date(
    (todayDate?.getFullYear() ?? 2026) + 5,
    11
  );

  function handleSelect(range: DateRange | undefined) {
    if (!range?.from) {
      onChange({ startDate: "", endDate: "" });
      return;
    }
    const nextStart = formatLocalDate(range.from);
    const nextEnd = range.to ? formatLocalDate(range.to) : "";
    onChange({ startDate: nextStart, endDate: nextEnd });
    if (nextStart && nextEnd && startDate && !endDate) {
      setOpen(false);
    }
  }

  function handleQuickLast30() {
    if (!todayDate) return;
    const startDt = new Date(
      todayDate.getFullYear(),
      todayDate.getMonth(),
      todayDate.getDate() - 29
    );
    onChange({ startDate: formatLocalDate(startDt), endDate: todayStr });
    setOpen(false);
  }

  function handleQuickMonth() {
    if (!todayDate) return;
    const monthStart = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
    onChange({ startDate: formatLocalDate(monthStart), endDate: todayStr });
    setOpen(false);
  }

  function handleClear() {
    onChange({ startDate: "", endDate: "" });
    setOpen(false);
  }

  let displayLabel = placeholder;
  if (startDate && endDate) {
    displayLabel =
      startDate === endDate ? startDate : `${startDate} ~ ${endDate}`;
  } else if (startDate) {
    displayLabel = `${startDate} 起`;
  } else if (endDate) {
    displayLabel = `截至 ${endDate}`;
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={ariaLabel}
          className={cn(
            "h-9 w-full justify-start gap-2 rounded-lg border-input bg-card px-3 text-left text-sm font-normal tabular-nums hover:border-foreground/30 hover:bg-card",
            !startDate && !endDate && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{displayLabel}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        collisionPadding={{ top: 12, right: 12, bottom: 84, left: 12 }}
        className="z-[60] w-auto overflow-hidden p-0"
      >
        <Calendar
          mode="range"
          selected={selectedRange}
          onSelect={handleSelect}
          defaultMonth={fromDate ?? todayDate}
          today={todayDate}
          locale={zhCN}
          weekStartsOn={1}
          captionLayout="dropdown"
          startMonth={dropdownStartMonth}
          endMonth={dropdownEndMonth}
          formatters={{
            formatMonthDropdown: (date) => `${date.getMonth() + 1}月`,
          }}
        />
        <div className="flex items-center justify-between gap-2 border-t border-border/70 px-3 py-2">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleQuickLast30}
              className="rounded-full text-brand-deep hover:bg-brand-soft/60 hover:text-brand-deep"
            >
              近30天
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleQuickMonth}
              className="rounded-full text-muted-foreground"
            >
              本月
            </Button>
          </div>
          {clearable && (startDate || endDate) && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleClear}
              className="rounded-full text-muted-foreground"
            >
              清除
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
