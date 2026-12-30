import crypto from "crypto";
import { roundMoney, roundRate } from "@/lib/billing";
import { formatChinaIso } from "@/lib/time";
import type {
  BankCode,
  FxSource,
  StatementType,
  SyncedEmailRecord,
} from "@/lib/types";
import { isRepaymentTransaction } from "./classification";
import { getDb } from "./connection";
import { normalizePagination } from "./pagination";

export function getSyncedEmailUids(): Set<number> {
  const rows = getDb()
    .prepare("SELECT uid FROM synced_emails WHERE status = 'success'")
    .all() as Array<{ uid: number }>;
  return new Set(rows.map((r) => r.uid));
}

export function listSyncedEmailsPage(params?: {
  page?: number;
  pageSize?: number;
  bank?: BankCode | "all" | null;
}): {
  items: SyncedEmailRecord[];
  total: number;
  page: number;
  pageSize: number;
} {
  const db = getDb();
  const { page, pageSize, offset } = normalizePagination(
    params?.page,
    params?.pageSize
  );

  const whereClauses: string[] = [];
  const args: unknown[] = [];
  if (params?.bank === "cmb" || params?.bank === "abc") {
    whereClauses.push("bank = ?");
    args.push(params.bank);
  }
  const whereSql =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM synced_emails ${whereSql}`)
    .get(...args) as { total: number };

  const items = db
    .prepare(
      `SELECT * FROM synced_emails ${whereSql}
       ORDER BY COALESCE(statement_date, email_date, synced_at) DESC, uid DESC
       LIMIT ? OFFSET ?`
    )
    .all(...args, pageSize, offset) as SyncedEmailRecord[];

  return {
    items,
    total: countRow.total,
    page,
    pageSize,
  };
}

export interface SaveTransactionInput {
  transDate: string;
  transTime?: string | null;
  currency?: string;
  amount: number;
  originalCurrency?: string | null;
  originalAmount?: number | null;
  exchangeRate?: number | null;
  fxSource?: FxSource | null;
  cardLast4?: string | null;
  transType?: string;
  channel?: string | null;
  merchant: string;
  category?: string;
  rawDescription?: string | null;
  note?: string | null;
}

export interface SaveDailyBillReportInput {
  emailUid: number;
  bank?: BankCode;
  statementType?: StatementType;
  messageId?: string | null;
  subject?: string | null;
  emailDate?: string | null;
  statementDate?: string | null;
  availableCredit?: number | null;
  pointsBalance?: number | null;
  transactions: SaveTransactionInput[];
}

function buildDedupeTupleBase(bank: BankCode, tx: SaveTransactionInput): string {
  const effectiveCurrency = (
    tx.originalCurrency ??
    tx.currency ??
    "CNY"
  )
    .trim()
    .toUpperCase();
  const effectiveAmount = Number(tx.originalAmount ?? tx.amount).toFixed(2);
  return [
    bank === "cmb" ? "" : bank,
    tx.transDate.trim(),
    (tx.transTime ?? "").trim(),
    effectiveCurrency,
    effectiveAmount,
    (tx.cardLast4 ?? "").trim(),
    (tx.rawDescription ?? tx.merchant).trim(),
  ].join("|");
}

function buildDedupeKey(
  emailUid: number,
  bank: BankCode,
  tx: SaveTransactionInput,
  occurrenceIndex: number
): string {
  if (bank === "cmb" && occurrenceIndex === 1 && !tx.originalCurrency) {
    const legacyRaw = [
      String(emailUid),
      tx.transDate.trim(),
      (tx.transTime ?? "").trim(),
      (tx.currency ?? "CNY").trim().toUpperCase(),
      Number(tx.amount).toFixed(2),
      (tx.cardLast4 ?? "").trim(),
      (tx.rawDescription ?? tx.merchant).trim(),
    ].join("|");
    return crypto.createHash("sha256").update(legacyRaw).digest("hex");
  }

  const effectiveCurrency = (
    tx.originalCurrency ??
    tx.currency ??
    "CNY"
  )
    .trim()
    .toUpperCase();
  const effectiveAmount = Number(tx.originalAmount ?? tx.amount).toFixed(2);
  const parts =
    bank === "cmb"
      ? [
          String(emailUid),
          tx.transDate.trim(),
          (tx.transTime ?? "").trim(),
          effectiveCurrency,
          effectiveAmount,
          (tx.cardLast4 ?? "").trim(),
          (tx.rawDescription ?? tx.merchant).trim(),
          `#${occurrenceIndex}`,
        ]
      : [
          bank,
          String(emailUid),
          tx.transDate.trim(),
          (tx.transTime ?? "").trim(),
          effectiveCurrency,
          effectiveAmount,
          (tx.cardLast4 ?? "").trim(),
          (tx.rawDescription ?? tx.merchant).trim(),
          `#${occurrenceIndex}`,
        ];
  return crypto.createHash("sha256").update(parts.join("|")).digest("hex");
}

export function saveDailyBillReport(input: SaveDailyBillReportInput): {
  insertedCount: number;
  skippedCount: number;
} {
  const db = getDb();
  const bank: BankCode = input.bank ?? "cmb";
  const statementType: StatementType =
    input.statementType ?? (bank === "abc" ? "monthly" : "daily");

  const validTransactions = input.transactions.filter(
    (item) =>
      !isRepaymentTransaction(
        item.transType ?? "消费",
        item.merchant,
        item.rawDescription
      )
  );

  const upsertEmail = db.prepare(`
    INSERT INTO synced_emails (
      uid, message_id, bank, statement_type, subject, email_date, statement_date,
      available_credit, points_balance, tx_count, status, error_message, is_demo, synced_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'success', NULL, 0, datetime('now', '+8 hours'))
    ON CONFLICT(uid) DO UPDATE SET
      message_id = COALESCE(excluded.message_id, synced_emails.message_id),
      bank = excluded.bank,
      statement_type = excluded.statement_type,
      subject = COALESCE(excluded.subject, synced_emails.subject),
      email_date = COALESCE(excluded.email_date, synced_emails.email_date),
      statement_date = COALESCE(excluded.statement_date, synced_emails.statement_date),
      available_credit = COALESCE(excluded.available_credit, synced_emails.available_credit),
      points_balance = COALESCE(excluded.points_balance, synced_emails.points_balance),
      tx_count = excluded.tx_count,
      status = 'success',
      error_message = NULL,
      is_demo = 0,
      synced_at = datetime('now', '+8 hours')
  `);

  const insertTx = db.prepare(`
    INSERT OR IGNORE INTO transactions (
      email_uid, dedupe_key, bank, trans_date, trans_time, currency, amount,
      original_currency, original_amount, exchange_rate, fx_source,
      card_last4, trans_type, channel, merchant, category, raw_description, note, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);

  let insertedCount = 0;
  let skippedCount = 0;
  const occurrenceCounts = new Map<string, number>();

  const runTx = db.transaction(() => {
    upsertEmail.run(
      input.emailUid,
      input.messageId ?? null,
      bank,
      statementType,
      input.subject ??
        (bank === "abc" ? "中国农业银行金穗信用卡电子对账单" : "每日信用管家"),
      input.emailDate ? formatChinaIso(input.emailDate) : null,
      input.statementDate ?? null,
      input.availableCredit ?? null,
      input.pointsBalance ?? null,
      validTransactions.length
    );

    for (const item of validTransactions) {
      const tupleKey = buildDedupeTupleBase(bank, item);
      const nextOccurrence = (occurrenceCounts.get(tupleKey) ?? 0) + 1;
      occurrenceCounts.set(tupleKey, nextOccurrence);

      const dedupeKey = buildDedupeKey(
        input.emailUid,
        bank,
        item,
        nextOccurrence
      );
      const normalizedOrigCurrency = item.originalCurrency
        ? item.originalCurrency.trim().toUpperCase()
        : null;
      const isForeign =
        Boolean(normalizedOrigCurrency) && normalizedOrigCurrency !== "CNY";

      const res = insertTx.run(
        input.emailUid,
        dedupeKey,
        bank,
        item.transDate.trim(),
        item.transTime ?? null,
        "CNY",
        roundMoney(Math.abs(Number(item.amount))),
        isForeign ? normalizedOrigCurrency : null,
        isForeign && item.originalAmount != null
          ? roundMoney(Math.abs(Number(item.originalAmount)))
          : null,
        isForeign && item.exchangeRate != null
          ? roundRate(Number(item.exchangeRate))
          : null,
        isForeign ? item.fxSource ?? "estimated" : null,
        item.cardLast4 ?? null,
        item.transType ?? "消费",
        item.channel ?? "直接消费",
        item.merchant.trim(),
        item.category ?? "其他",
        item.rawDescription ?? null,
        item.note ?? null
      );
      if (res.changes > 0) {
        insertedCount += 1;
      } else {
        skippedCount += 1;
      }
    }
  });

  runTx();
  return { insertedCount, skippedCount };
}
