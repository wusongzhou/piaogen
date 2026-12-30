import type Database from "better-sqlite3";
import { roundMoney } from "@/lib/billing";
import { nowChinaDate, shiftDateStr } from "@/lib/time";
import type {
  BankCode,
  BankSnapshots,
  DashboardStats,
  TransactionRecord,
} from "@/lib/types";
import { BANK_SHORT_LABELS } from "@/lib/types";
import {
  isCreditTransaction,
  NOT_REPAYMENT_SQL,
} from "./classification";
import { getDb } from "./connection";

function buildDateRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  let cur = startDate;
  let guard = 0;
  while (cur && cur <= endDate && guard < 400) {
    dates.push(cur);
    cur = shiftDateStr(cur, 1);
    guard += 1;
  }
  return dates;
}

function getLatestBankEmailSnapshot(
  db: Database.Database,
  bank: BankCode
): {
  statement_date: string | null;
  email_date: string | null;
  available_credit: number | null;
  points_balance: number | null;
  syncedEmails: number;
} {
  const latestEmail = db
    .prepare(
      `SELECT statement_date, email_date, available_credit, points_balance
       FROM synced_emails
       WHERE status = 'success' AND bank = ? AND (available_credit IS NOT NULL OR points_balance IS NOT NULL)
       ORDER BY COALESCE(statement_date, email_date, synced_at) DESC, uid DESC
       LIMIT 1`
    )
    .get(bank) as
    | {
        statement_date: string | null;
        email_date: string | null;
        available_credit: number | null;
        points_balance: number | null;
      }
    | undefined;

  const countRow = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM synced_emails WHERE status = 'success' AND bank = ?"
    )
    .get(bank) as { cnt: number };

  return {
    statement_date:
      latestEmail?.statement_date ??
      latestEmail?.email_date?.slice(0, 10) ??
      null,
    email_date: latestEmail?.email_date ?? null,
    available_credit: latestEmail?.available_credit ?? null,
    points_balance: latestEmail?.points_balance ?? null,
    syncedEmails: countRow.cnt,
  };
}

export function getDashboardStats(params?: {
  startDate?: string | null;
  endDate?: string | null;
  days?: number | null;
  bank?: BankCode | "all" | null;
}): DashboardStats {
  const db = getDb();
  const today = nowChinaDate();

  let startDate = params?.startDate ?? null;
  let endDate = params?.endDate ?? null;
  const days = params?.days ?? null;
  const bankFilter: BankCode | "all" =
    params?.bank === "cmb" || params?.bank === "abc" ? params.bank : "all";

  if (days && days > 0 && !startDate && !endDate) {
    endDate = today;
    startDate = shiftDateStr(today, -(days - 1)) || today;
  }

  const whereClauses: string[] = [NOT_REPAYMENT_SQL];
  const queryParams: unknown[] = [];
  if (startDate) {
    whereClauses.push("trans_date >= ?");
    queryParams.push(startDate);
  }
  if (endDate) {
    whereClauses.push("trans_date <= ?");
    queryParams.push(endDate);
  }
  if (bankFilter !== "all") {
    whereClauses.push("bank = ?");
    queryParams.push(bankFilter);
  }
  const whereSql =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT * FROM transactions ${whereSql} ORDER BY trans_date DESC, COALESCE(trans_time, '00:00:00') DESC, id DESC`
    )
    .all(...queryParams) as TransactionRecord[];

  let totalSpent = 0;
  let refundAmount = 0;
  let effectiveTxCount = 0;
  const activeDaySet = new Set<string>();
  const dailyMap = new Map<string, { amount: number; count: number }>();
  const categoryMap = new Map<string, { amount: number; count: number }>();
  const channelMap = new Map<string, { amount: number; count: number }>();
  const cardMap = new Map<string, { amount: number; count: number }>();
  const visibleRows: TransactionRecord[] = [];

  for (const tx of rows) {
    visibleRows.push(tx);
    effectiveTxCount += 1;

    const isRefund = isCreditTransaction(tx.trans_type, tx.amount);
    const absAmount = Math.abs(tx.amount);

    if (isRefund) {
      refundAmount += absAmount;
      continue;
    }

    totalSpent += absAmount;
    activeDaySet.add(tx.trans_date);

    const dEntry = dailyMap.get(tx.trans_date) ?? { amount: 0, count: 0 };
    dEntry.amount += absAmount;
    dEntry.count += 1;
    dailyMap.set(tx.trans_date, dEntry);

    const cat = tx.category || "其他";
    const cEntry = categoryMap.get(cat) ?? { amount: 0, count: 0 };
    cEntry.amount += absAmount;
    cEntry.count += 1;
    categoryMap.set(cat, cEntry);

    const ch = tx.channel || "直接消费";
    const chEntry = channelMap.get(ch) ?? { amount: 0, count: 0 };
    chEntry.amount += absAmount;
    chEntry.count += 1;
    channelMap.set(ch, chEntry);

    const bankShort = BANK_SHORT_LABELS[tx.bank] ?? "招行";
    const card = tx.card_last4
      ? `${bankShort} · 尾号${tx.card_last4}`
      : `${bankShort} · 未标注`;
    const cardEntry = cardMap.get(card) ?? { amount: 0, count: 0 };
    cardEntry.amount += absAmount;
    cardEntry.count += 1;
    cardMap.set(card, cardEntry);
  }

  totalSpent = roundMoney(totalSpent);
  refundAmount = roundMoney(refundAmount);
  const netSpent = roundMoney(totalSpent - refundAmount);

  let dailySeries: Array<{ date: string; amount: number; count: number }> = [];
  if (startDate && endDate) {
    const allDates = buildDateRange(startDate, endDate);
    dailySeries = allDates.map((d) => {
      const found = dailyMap.get(d);
      return {
        date: d,
        amount: found ? roundMoney(found.amount) : 0,
        count: found ? found.count : 0,
      };
    });
  } else {
    dailySeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, val]) => ({
        date,
        amount: roundMoney(val.amount),
        count: val.count,
      }));
  }

  const windowDays =
    dailySeries.length > 0 ? dailySeries.length : activeDaySet.size || 1;
  const dailyAvg = roundMoney(totalSpent / windowDays);

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, val]) => ({
      category,
      amount: roundMoney(val.amount),
      count: val.count,
      percentage:
        totalSpent > 0 ? Math.round((val.amount / totalSpent) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const channelBreakdown = Array.from(channelMap.entries())
    .map(([channel, val]) => ({
      channel,
      amount: roundMoney(val.amount),
      count: val.count,
      percentage:
        totalSpent > 0 ? Math.round((val.amount / totalSpent) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const cardBreakdown = Array.from(cardMap.entries())
    .map(([cardLast4, val]) => ({
      cardLast4,
      amount: roundMoney(val.amount),
      count: val.count,
    }))
    .sort((a, b) => b.amount - a.amount);

  const cmbSnap = getLatestBankEmailSnapshot(db, "cmb");
  const abcSnap = getLatestBankEmailSnapshot(db, "abc");

  const bankSnapshots: BankSnapshots = {
    cmb: {
      availableCredit: cmbSnap.available_credit,
      pointsBalance: cmbSnap.points_balance,
      latestStatementDate: cmbSnap.statement_date,
      syncedEmails: cmbSnap.syncedEmails,
    },
    abc: {
      creditLimit: abcSnap.available_credit,
      pointsBalance: abcSnap.points_balance,
      latestStatementDate: abcSnap.statement_date,
      syncedEmails: abcSnap.syncedEmails,
    },
  };

  const creditBank: BankCode = bankFilter === "abc" ? "abc" : "cmb";
  const creditRows = db
    .prepare(
      `SELECT date, availableCredit, pointsBalance FROM (
         SELECT COALESCE(statement_date, substr(email_date, 1, 10)) AS date,
                available_credit AS availableCredit,
                points_balance AS pointsBalance
         FROM synced_emails
         WHERE status = 'success' AND bank = ? AND (available_credit IS NOT NULL OR points_balance IS NOT NULL)
         ORDER BY date DESC
         LIMIT 60
       ) ORDER BY date ASC`
    )
    .all(creditBank) as Array<{
    date: string;
    availableCredit: number | null;
    pointsBalance: number | null;
  }>;

  const activeSnapshot = bankFilter === "abc" ? abcSnap : cmbSnap;
  const totalSyncedEmails =
    bankFilter === "cmb"
      ? cmbSnap.syncedEmails
      : bankFilter === "abc"
        ? abcSnap.syncedEmails
        : cmbSnap.syncedEmails + abcSnap.syncedEmails;

  const allLatestDate =
    [cmbSnap.statement_date, abcSnap.statement_date]
      .filter((d): d is string => Boolean(d))
      .sort()
      .at(-1) ?? null;

  return {
    range: { startDate, endDate, days, bank: bankFilter },
    kpis: {
      totalSpent,
      refundAmount,
      netSpent,
      txCount: effectiveTxCount,
      dailyAvg,
      activeDays: activeDaySet.size,
      availableCredit: activeSnapshot.available_credit,
      pointsBalance: activeSnapshot.points_balance,
      latestStatementDate:
        bankFilter === "all" ? allLatestDate : activeSnapshot.statement_date,
      totalSyncedEmails,
    },
    bankSnapshots,
    dailySeries,
    categoryBreakdown,
    channelBreakdown,
    cardBreakdown,
    creditHistory: creditRows,
    recentTransactions: visibleRows.slice(0, 8),
  };
}
