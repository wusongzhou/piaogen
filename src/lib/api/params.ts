import { NextRequest, NextResponse } from "next/server";
import type { BankCode } from "@/lib/types";

export function parsePositiveIntId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function parsePositiveIntParam(
  raw: string | null,
  fallback: number
): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function parseBankFilter(raw: string | null): BankCode | "all" {
  return raw === "cmb" || raw === "abc" ? raw : "all";
}

export function parseTransactionFilterParams(sp: URLSearchParams): {
  startDate: string | null;
  endDate: string | null;
  bank: BankCode | "all";
  category: string | null;
  channel: string | null;
  cardLast4: string | null;
  keyword: string | null;
  sortBy: "trans_date" | "amount";
  sortDir: "asc" | "desc";
} {
  return {
    startDate: sp.get("startDate"),
    endDate: sp.get("endDate"),
    bank: parseBankFilter(sp.get("bank")),
    category: sp.get("category"),
    channel: sp.get("channel"),
    cardLast4: sp.get("cardLast4"),
    keyword: sp.get("keyword"),
    sortBy: sp.get("sortBy") === "amount" ? "amount" : "trans_date",
    sortDir: sp.get("sortDir") === "asc" ? "asc" : "desc",
  };
}

export async function readJsonBody<T = unknown>(
  req: NextRequest
): Promise<
  { ok: true; data: T } | { ok: false; response: NextResponse }
> {
  try {
    const data = (await req.json()) as T;
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "请求体格式无效" }, { status: 400 }),
    };
  }
}
