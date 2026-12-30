import type { BankCode, FxSource } from "@/lib/types";

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function roundRate(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * Returns true if a transaction represents a credit (refund, reversal, or cashback)
 * that offsets spending rather than adding to it.
 */
export function isCreditTransaction(
  transType: string,
  amount?: number
): boolean {
  return (
    transType.includes("退") ||
    transType.includes("冲正") ||
    transType.includes("返现") ||
    (amount !== undefined && amount < 0)
  );
}

export function formatMoney(n: number | null | undefined): string {
  if (n === null || n === undefined) return "--";
  return n.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function formatUsd(n: number): string {
  if (!n) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(3)}`;
}

export const FX_SOURCE_LABELS: Record<FxSource, string> = {
  bank_settled: "银行实结",
  estimated: "参考汇率估算",
  manual: "手动校准",
};

export const BANK_FILTER_OPTIONS: ReadonlyArray<{
  value: BankCode | "all";
  label: string;
}> = [
  { value: "all", label: "全部银行" },
  { value: "cmb", label: "招行" },
  { value: "abc", label: "农行" },
];
