import { roundMoney, roundRate } from "@/lib/billing";
import type { BankCode, TransactionRecord } from "@/lib/types";
import { NOT_REPAYMENT_SQL } from "./classification";
import { getDb } from "./connection";
import { normalizePagination } from "./pagination";

export interface TransactionFilterParams {
  startDate?: string | null;
  endDate?: string | null;
  bank?: BankCode | "all" | null;
  category?: string | null;
  channel?: string | null;
  cardLast4?: string | null;
  keyword?: string | null;
  page?: number;
  pageSize?: number;
  sortBy?: "trans_date" | "amount";
  sortDir?: "asc" | "desc";
}

function buildTransactionWhereAndOrder(
  params: Omit<TransactionFilterParams, "page" | "pageSize">
): {
  whereSql: string;
  args: unknown[];
  orderSql: string;
} {
  const where: string[] = [NOT_REPAYMENT_SQL];
  const args: unknown[] = [];

  if (params.startDate) {
    where.push("trans_date >= ?");
    args.push(params.startDate);
  }
  if (params.endDate) {
    where.push("trans_date <= ?");
    args.push(params.endDate);
  }
  if (params.bank === "cmb" || params.bank === "abc") {
    where.push("bank = ?");
    args.push(params.bank);
  }
  if (params.category && params.category !== "all") {
    where.push("category = ?");
    args.push(params.category);
  }
  if (params.channel && params.channel !== "all") {
    where.push("channel = ?");
    args.push(params.channel);
  }
  if (params.cardLast4 && params.cardLast4 !== "all") {
    where.push("card_last4 = ?");
    args.push(params.cardLast4);
  }
  if (params.keyword && params.keyword.trim()) {
    const kw = `%${params.keyword.trim()}%`;
    where.push("(merchant LIKE ? OR raw_description LIKE ? OR note LIKE ?)");
    args.push(kw, kw, kw);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const sortCol = params.sortBy === "amount" ? "amount" : "trans_date";
  const sortDir = params.sortDir === "asc" ? "ASC" : "DESC";
  const orderSql =
    sortCol === "trans_date"
      ? `ORDER BY trans_date ${sortDir}, COALESCE(trans_time, '00:00:00') ${sortDir}, id ${sortDir}`
      : `ORDER BY amount ${sortDir}, trans_date DESC, id DESC`;

  return { whereSql, args, orderSql };
}

export function listTransactions(params: TransactionFilterParams): {
  items: TransactionRecord[];
  total: number;
  totalAmount: number;
  page: number;
  pageSize: number;
  filters: {
    banks: BankCode[];
    categories: string[];
    channels: string[];
    cards: string[];
  };
} {
  const db = getDb();
  const { whereSql, args, orderSql } = buildTransactionWhereAndOrder(params);
  const { page, pageSize, offset } = normalizePagination(
    params.page,
    params.pageSize,
    25,
    200
  );

  const aggRow = db
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN trans_type LIKE '%退%' OR trans_type LIKE '%返现%' OR trans_type LIKE '%冲正%' OR amount < 0 THEN -ABS(amount) ELSE amount END), 0) AS totalAmount
       FROM transactions ${whereSql}`
    )
    .get(...args) as { total: number; totalAmount: number };

  const items = db
    .prepare(
      `SELECT * FROM transactions ${whereSql} ${orderSql} LIMIT ? OFFSET ?`
    )
    .all(...args, pageSize, offset) as TransactionRecord[];

  const banks = (
    db
      .prepare(
        "SELECT DISTINCT bank FROM transactions WHERE bank IS NOT NULL ORDER BY bank DESC"
      )
      .all() as Array<{ bank: BankCode }>
  ).map((r) => r.bank);

  const categories = (
    db
      .prepare(
        "SELECT DISTINCT category FROM transactions WHERE category IS NOT NULL ORDER BY category"
      )
      .all() as Array<{ category: string }>
  ).map((r) => r.category);

  const channels = (
    db
      .prepare(
        "SELECT DISTINCT channel FROM transactions WHERE channel IS NOT NULL ORDER BY channel"
      )
      .all() as Array<{ channel: string }>
  ).map((r) => r.channel);

  const cards = (
    db
      .prepare(
        "SELECT DISTINCT card_last4 FROM transactions WHERE card_last4 IS NOT NULL ORDER BY card_last4"
      )
      .all() as Array<{ card_last4: string }>
  ).map((r) => r.card_last4);

  return {
    items,
    total: aggRow.total,
    totalAmount: roundMoney(aggRow.totalAmount),
    page,
    pageSize,
    filters: { banks, categories, channels, cards },
  };
}

export function listAllFilteredTransactions(
  params: Omit<TransactionFilterParams, "page" | "pageSize">
): TransactionRecord[] {
  const db = getDb();
  const { whereSql, args, orderSql } = buildTransactionWhereAndOrder(params);
  return db
    .prepare(`SELECT * FROM transactions ${whereSql} ${orderSql} LIMIT 50000`)
    .all(...args) as TransactionRecord[];
}

export function updateTransaction(
  id: number,
  patch: {
    category?: string;
    note?: string | null;
    merchant?: string;
    trans_type?: string;
    amount?: number;
  }
): TransactionRecord | null {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM transactions WHERE id = ?")
    .get(id) as TransactionRecord | undefined;
  if (!existing) return null;

  const sets: string[] = [];
  const args: unknown[] = [];

  if (patch.category !== undefined) {
    sets.push("category = ?");
    args.push(patch.category);
  }
  if (patch.note !== undefined) {
    sets.push("note = ?");
    args.push(patch.note);
  }
  if (patch.merchant !== undefined) {
    sets.push("merchant = ?");
    args.push(patch.merchant);
  }
  if (patch.trans_type !== undefined) {
    sets.push("trans_type = ?");
    args.push(patch.trans_type);
  }
  if (
    patch.amount !== undefined &&
    Number.isFinite(patch.amount) &&
    patch.amount > 0
  ) {
    const newAmount = roundMoney(patch.amount);
    sets.push("amount = ?");
    args.push(newAmount);

    if (
      existing.original_currency &&
      existing.original_currency !== "CNY" &&
      existing.original_amount &&
      existing.original_amount > 0
    ) {
      const rate = roundRate(newAmount / existing.original_amount);
      sets.push("exchange_rate = ?", "fx_source = ?");
      args.push(rate, "manual");
    }
  }

  if (sets.length > 0) {
    args.push(id);
    db.prepare(`UPDATE transactions SET ${sets.join(", ")} WHERE id = ?`).run(
      ...args
    );
  }

  const updated = db
    .prepare("SELECT * FROM transactions WHERE id = ?")
    .get(id) as TransactionRecord | undefined;
  return updated ?? null;
}

export function deleteTransaction(id: number): boolean {
  const res = getDb().prepare("DELETE FROM transactions WHERE id = ?").run(id);
  return res.changes > 0;
}
