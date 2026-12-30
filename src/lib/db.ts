import crypto from "crypto";
import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { formatChinaIso, nowChinaDate, nowChinaIso } from "@/lib/time";
import type {
  AiUsageLogRecord,
  AiUsageOverview,
  AiUsageStats,
  AppSettings,
  BankCode,
  BankSnapshots,
  DashboardStats,
  FlashCapsuleRecord,
  FlashCapsuleSummary,
  FxSource,
  PetDewormingRecord,
  PetDewormingSummary,
  PetDewormingTrackStatus,
  PetDewormingType,
  StatementType,
  SyncedEmailRecord,
  SyncRunRecord,
  TransactionRecord,
} from "@/lib/types";
import { BANK_SHORT_LABELS } from "@/lib/types";

declare global {
  var __cmbSqliteDb: Database.Database | undefined;
}

const DEFAULT_SETTINGS: AppSettings = {
  cron_enabled: "true",
  cron_expression: "0 17 * * *",
  default_sync_days: "30",
  mail_sender: "ccsvc@message.cmbchina.com",
  mail_subject: "每日信用管家",
  cmb_enabled: "true",
  abc_enabled: "true",
  abc_mail_sender: "e-statement@creditcard.abchina.com.cn",
  abc_mail_subject: "金穗信用卡电子对账单",
  abc_sync_days: "45",
  sync_model: "",
  chat_model: "",
};

function getDbPath(): string {
  return process.env.SQLITE_DB_PATH || path.join(process.cwd(), "data", "bills.db");
}

function initSchema(db: Database.Database): void {
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS synced_emails (
      uid INTEGER PRIMARY KEY,
      message_id TEXT,
      subject TEXT,
      email_date TEXT,
      statement_date TEXT,
      available_credit REAL,
      points_balance INTEGER,
      tx_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'success',
      error_message TEXT,
      is_demo INTEGER DEFAULT 0,
      synced_at TEXT DEFAULT (datetime('now', '+8 hours'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email_uid INTEGER NOT NULL,
      dedupe_key TEXT NOT NULL UNIQUE,
      trans_date TEXT NOT NULL,
      trans_time TEXT,
      currency TEXT NOT NULL DEFAULT 'CNY',
      amount REAL NOT NULL,
      card_last4 TEXT,
      trans_type TEXT NOT NULL DEFAULT '消费',
      channel TEXT,
      merchant TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '其他',
      raw_description TEXT,
      note TEXT,
      is_demo INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now', '+8 hours'))
    );

    CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(trans_date);
    CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions(category);
    CREATE INDEX IF NOT EXISTS idx_tx_card ON transactions(card_last4);
    CREATE INDEX IF NOT EXISTS idx_tx_email_uid ON transactions(email_uid);

    CREATE TABLE IF NOT EXISTS sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trigger_type TEXT NOT NULL,
      status TEXT NOT NULL,
      emails_found INTEGER DEFAULT 0,
      emails_synced INTEGER DEFAULT 0,
      transactions_saved INTEGER DEFAULT 0,
      model TEXT,
      input_tokens INTEGER DEFAULT 0,
      output_tokens INTEGER DEFAULT 0,
      cache_read_tokens INTEGER DEFAULT 0,
      cache_creation_tokens INTEGER DEFAULT 0,
      cost_usd REAL DEFAULT 0,
      duration_ms INTEGER DEFAULT 0,
      num_turns INTEGER DEFAULT 0,
      log TEXT,
      started_at TEXT DEFAULT (datetime('now', '+8 hours')),
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scene TEXT NOT NULL,
      model TEXT,
      input_tokens INTEGER DEFAULT 0,
      output_tokens INTEGER DEFAULT 0,
      cache_read_tokens INTEGER DEFAULT 0,
      cache_creation_tokens INTEGER DEFAULT 0,
      cost_usd REAL DEFAULT 0,
      num_turns INTEGER DEFAULT 0,
      duration_ms INTEGER DEFAULT 0,
      summary TEXT,
      created_at TEXT DEFAULT (datetime('now', '+8 hours'))
    );

    CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON ai_usage_logs(created_at);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now', '+8 hours'))
    );

    CREATE TABLE IF NOT EXISTS pet_deworming_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pet_name TEXT NOT NULL DEFAULT '妞妞',
      deworm_type TEXT NOT NULL DEFAULT 'both',
      brand TEXT,
      deworm_date TEXT NOT NULL,
      cycle_days INTEGER NOT NULL DEFAULT 30,
      next_due_date TEXT NOT NULL,
      weight_kg REAL,
      note TEXT,
      created_at TEXT DEFAULT (datetime('now', '+8 hours'))
    );
    CREATE INDEX IF NOT EXISTS idx_pet_deworming_date ON pet_deworming_logs(deworm_date DESC, id DESC);

    CREATE TABLE IF NOT EXISTS flash_capsules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      tag TEXT,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      duration_sec INTEGER,
      created_at TEXT DEFAULT (datetime('now', '+8 hours'))
    );
    CREATE INDEX IF NOT EXISTS idx_flash_capsules_started
      ON flash_capsules(started_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_flash_capsules_ended
      ON flash_capsules(ended_at);
  `);

  // Safely migrate existing sync_runs table with new model & token columns
  const syncRunCols = new Set(
    (
      db.prepare("PRAGMA table_info(sync_runs)").all() as Array<{ name: string }>
    ).map((c) => c.name)
  );
  const syncRunMigrations: Array<[string, string]> = [
    ["model", "TEXT"],
    ["input_tokens", "INTEGER DEFAULT 0"],
    ["output_tokens", "INTEGER DEFAULT 0"],
    ["cache_read_tokens", "INTEGER DEFAULT 0"],
    ["cache_creation_tokens", "INTEGER DEFAULT 0"],
    ["cost_usd", "REAL DEFAULT 0"],
    ["duration_ms", "INTEGER DEFAULT 0"],
    ["num_turns", "INTEGER DEFAULT 0"],
  ];
  for (const [col, colDef] of syncRunMigrations) {
    if (!syncRunCols.has(col)) {
      db.exec(`ALTER TABLE sync_runs ADD COLUMN ${col} ${colDef}`);
    }
  }

  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)`
  );
  const seedTx = db.transaction(() => {
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      insertSetting.run(k, v);
    }
  });
  seedTx();

  ensureMultiBankSchema(db);
  normalizeLegacyUtcEmailDates(db);
}

let multiBankSchemaEnsured = false;

function ensureMultiBankSchema(db: Database.Database): void {
  if (multiBankSchemaEnsured) return;

  const emailCols = new Set(
    (
      db.prepare("PRAGMA table_info(synced_emails)").all() as Array<{
        name: string;
      }>
    ).map((c) => c.name)
  );
  const emailMigrations: Array<[string, string]> = [
    ["bank", "TEXT NOT NULL DEFAULT 'cmb'"],
    ["statement_type", "TEXT NOT NULL DEFAULT 'daily'"],
  ];
  for (const [col, colDef] of emailMigrations) {
    if (!emailCols.has(col)) {
      db.exec(`ALTER TABLE synced_emails ADD COLUMN ${col} ${colDef}`);
    }
  }

  const txCols = new Set(
    (
      db.prepare("PRAGMA table_info(transactions)").all() as Array<{
        name: string;
      }>
    ).map((c) => c.name)
  );
  const txMigrations: Array<[string, string]> = [
    ["bank", "TEXT NOT NULL DEFAULT 'cmb'"],
    ["original_currency", "TEXT"],
    ["original_amount", "REAL"],
    ["exchange_rate", "REAL"],
    ["fx_source", "TEXT"],
  ];
  for (const [col, colDef] of txMigrations) {
    if (!txCols.has(col)) {
      db.exec(`ALTER TABLE transactions ADD COLUMN ${col} ${colDef}`);
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_tx_bank ON transactions(bank);
    CREATE TABLE IF NOT EXISTS fx_rates (
      currency TEXT NOT NULL,
      rate_date TEXT NOT NULL,
      rate REAL NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', '+8 hours')),
      PRIMARY KEY (currency, rate_date)
    );
  `);

  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)`
  );
  const seedTx = db.transaction(() => {
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      insertSetting.run(k, v);
    }
  });
  seedTx();

  multiBankSchemaEnsured = true;
}

/**
 * Normalize legacy `synced_emails.email_date` values stored in UTC (`...Z`) to Beijing Time (`+08:00`).
 */
function normalizeLegacyUtcEmailDates(db: Database.Database): void {
  const rows = db
    .prepare(
      `SELECT uid, email_date FROM synced_emails WHERE email_date LIKE '%Z' OR email_date LIKE '%z'`
    )
    .all() as Array<{ uid: number; email_date: string }>;
  if (rows.length === 0) return;

  const updateStmt = db.prepare(`UPDATE synced_emails SET email_date = ? WHERE uid = ?`);
  const tx = db.transaction(() => {
    for (const row of rows) {
      const normalized = formatChinaIso(row.email_date);
      if (normalized && normalized !== row.email_date) {
        updateStmt.run(normalized, row.uid);
      }
    }
  });
  tx();
}

export function getDb(): Database.Database {
  if (!globalThis.__cmbSqliteDb) {
    const dbPath = getDbPath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new Database(dbPath);
    initSchema(db);
    globalThis.__cmbSqliteDb = db;
  } else {
    ensureMultiBankSchema(globalThis.__cmbSqliteDb);
  }
  return globalThis.__cmbSqliteDb;
}

export function checkDbHealth(): boolean {
  const row = getDb().prepare("SELECT 1 AS ok").get() as { ok: number } | undefined;
  return row?.ok === 1;
}

export function getSettings(): AppSettings {
  const rows = getDb()
    .prepare("SELECT key, value FROM app_settings")
    .all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    cron_enabled: map.get("cron_enabled") ?? DEFAULT_SETTINGS.cron_enabled,
    cron_expression: map.get("cron_expression") ?? DEFAULT_SETTINGS.cron_expression,
    default_sync_days: map.get("default_sync_days") ?? DEFAULT_SETTINGS.default_sync_days,
    mail_sender: map.get("mail_sender") ?? DEFAULT_SETTINGS.mail_sender,
    mail_subject: map.get("mail_subject") ?? DEFAULT_SETTINGS.mail_subject,
    cmb_enabled: map.get("cmb_enabled") ?? DEFAULT_SETTINGS.cmb_enabled,
    abc_enabled: map.get("abc_enabled") ?? DEFAULT_SETTINGS.abc_enabled,
    abc_mail_sender: map.get("abc_mail_sender") ?? DEFAULT_SETTINGS.abc_mail_sender,
    abc_mail_subject: map.get("abc_mail_subject") ?? DEFAULT_SETTINGS.abc_mail_subject,
    abc_sync_days: map.get("abc_sync_days") ?? DEFAULT_SETTINGS.abc_sync_days,
    sync_model: map.get("sync_model") ?? DEFAULT_SETTINGS.sync_model,
    chat_model: map.get("chat_model") ?? DEFAULT_SETTINGS.chat_model,
  };
}

export function updateSettings(partial: Partial<AppSettings>): AppSettings {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (?, ?, datetime('now', '+8 hours'))
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = datetime('now', '+8 hours')
  `);
  const tx = db.transaction(() => {
    for (const [key, val] of Object.entries(partial)) {
      if (typeof val === "string" && key in DEFAULT_SETTINGS) {
        stmt.run(key, val);
      }
    }
  });
  tx();
  return getSettings();
}

export function getRawSetting(key: string): string | null {
  const row = getDb()
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setRawSetting(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?, datetime('now', '+8 hours'))
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = datetime('now', '+8 hours')`
    )
    .run(key, value);
}

export function deleteRawSetting(key: string): void {
  getDb().prepare("DELETE FROM app_settings WHERE key = ?").run(key);
}

export function getCachedFxRate(
  currency: string,
  rateDate: string
): { rate: number; source: string } | null {
  const row = getDb()
    .prepare(
      "SELECT rate, source FROM fx_rates WHERE currency = ? AND rate_date = ?"
    )
    .get(currency.toUpperCase(), rateDate) as
    | { rate: number; source: string }
    | undefined;
  return row ?? null;
}

export function saveCachedFxRate(
  currency: string,
  rateDate: string,
  rate: number,
  source: string
): void {
  getDb()
    .prepare(
      `INSERT INTO fx_rates (currency, rate_date, rate, source)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(currency, rate_date) DO UPDATE SET
         rate = excluded.rate,
         source = excluded.source`
    )
    .run(currency.toUpperCase(), rateDate, rate, source);
}

export function isCreditTransaction(transType: string, amount: number): boolean {
  return (
    transType.includes("退") ||
    transType.includes("冲正") ||
    transType.includes("返现") ||
    amount < 0
  );
}

const REPAYMENT_KEYWORDS = [
  "自动还款",
  "约定还款",
  "购汇还款",
  "掌银还款",
  "本期还款",
  "还款存入",
  "支付宝还款",
  "微信还款",
  "转账还款",
  "网银还款",
] as const;

export function isRepaymentTransaction(
  transType: string,
  merchant?: string,
  rawDescription?: string | null
): boolean {
  if (transType.includes("还款")) return true;
  if (transType.includes("退") || transType.includes("返现")) return false;
  const combined = `${merchant ?? ""} ${rawDescription ?? ""}`;
  return REPAYMENT_KEYWORDS.some((kw) => combined.includes(kw));
}

export function isEmailSynced(uid: number): boolean {
  const row = getDb()
    .prepare("SELECT uid FROM synced_emails WHERE uid = ? AND status = 'success'")
    .get(uid) as { uid: number } | undefined;
  return Boolean(row);
}

export function getSyncedEmailUids(): Set<number> {
  const rows = getDb()
    .prepare("SELECT uid FROM synced_emails WHERE status = 'success'")
    .all() as Array<{ uid: number }>;
  return new Set(rows.map((r) => r.uid));
}

export function listSyncedEmails(limit = 50): SyncedEmailRecord[] {
  return getDb()
    .prepare(
      `SELECT * FROM synced_emails ORDER BY COALESCE(statement_date, email_date, synced_at) DESC, uid DESC LIMIT ?`
    )
    .all(limit) as SyncedEmailRecord[];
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
  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 8));
  const offset = (page - 1) * pageSize;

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
  const isDemoInt = 0;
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
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'success', NULL, ?, datetime('now', '+8 hours'))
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
      is_demo = excluded.is_demo,
      synced_at = datetime('now', '+8 hours')
  `);

  const insertTx = db.prepare(`
    INSERT OR IGNORE INTO transactions (
      email_uid, dedupe_key, bank, trans_date, trans_time, currency, amount,
      original_currency, original_amount, exchange_rate, fx_source,
      card_last4, trans_type, channel, merchant, category, raw_description, note, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      input.subject ?? (bank === "abc" ? "中国农业银行金穗信用卡电子对账单" : "每日信用管家"),
      input.emailDate ? formatChinaIso(input.emailDate) : null,
      input.statementDate ?? null,
      input.availableCredit ?? null,
      input.pointsBalance ?? null,
      validTransactions.length,
      isDemoInt
    );

    for (const item of validTransactions) {
      const tupleKey = buildDedupeTupleBase(bank, item);
      const nextOccurrence = (occurrenceCounts.get(tupleKey) ?? 0) + 1;
      occurrenceCounts.set(tupleKey, nextOccurrence);

      const dedupeKey = buildDedupeKey(input.emailUid, bank, item, nextOccurrence);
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
        Math.round(Math.abs(Number(item.amount)) * 100) / 100,
        isForeign ? normalizedOrigCurrency : null,
        isForeign && item.originalAmount != null
          ? Math.round(Math.abs(Number(item.originalAmount)) * 100) / 100
          : null,
        isForeign && item.exchangeRate != null
          ? Math.round(Number(item.exchangeRate) * 10000) / 10000
          : null,
        isForeign ? item.fxSource ?? "estimated" : null,
        item.cardLast4 ?? null,
        item.transType ?? "消费",
        item.channel ?? "直接消费",
        item.merchant.trim(),
        item.category ?? "其他",
        item.rawDescription ?? null,
        item.note ?? null,
        isDemoInt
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

function getChinaTodayStr(): string {
  return nowChinaDate();
}

function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function buildDateRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  let cur = startDate;
  let guard = 0;
  while (cur <= endDate && guard < 400) {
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
      latestEmail?.statement_date ?? latestEmail?.email_date?.slice(0, 10) ?? null,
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
  const today = getChinaTodayStr();

  let startDate = params?.startDate ?? null;
  let endDate = params?.endDate ?? null;
  const days = params?.days ?? null;
  const bankFilter: BankCode | "all" =
    params?.bank === "cmb" || params?.bank === "abc" ? params.bank : "all";

  if (days && days > 0 && !startDate && !endDate) {
    endDate = today;
    startDate = shiftDateStr(today, -(days - 1));
  }

  const whereClauses: string[] = ["trans_type NOT LIKE '%还款%'"];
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
  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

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
    if (isRepaymentTransaction(tx.trans_type, tx.merchant, tx.raw_description)) {
      continue;
    }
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

  totalSpent = Math.round(totalSpent * 100) / 100;
  refundAmount = Math.round(refundAmount * 100) / 100;
  const netSpent = Math.round((totalSpent - refundAmount) * 100) / 100;

  let dailySeries: Array<{ date: string; amount: number; count: number }> = [];
  if (startDate && endDate) {
    const allDates = buildDateRange(startDate, endDate);
    dailySeries = allDates.map((d) => {
      const found = dailyMap.get(d);
      return {
        date: d,
        amount: found ? Math.round(found.amount * 100) / 100 : 0,
        count: found ? found.count : 0,
      };
    });
  } else {
    dailySeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, val]) => ({
        date,
        amount: Math.round(val.amount * 100) / 100,
        count: val.count,
      }));
  }

  const windowDays =
    dailySeries.length > 0 ? dailySeries.length : activeDaySet.size || 1;
  const dailyAvg = Math.round((totalSpent / windowDays) * 100) / 100;

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, val]) => ({
      category,
      amount: Math.round(val.amount * 100) / 100,
      count: val.count,
      percentage:
        totalSpent > 0 ? Math.round((val.amount / totalSpent) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const channelBreakdown = Array.from(channelMap.entries())
    .map(([channel, val]) => ({
      channel,
      amount: Math.round(val.amount * 100) / 100,
      count: val.count,
      percentage:
        totalSpent > 0 ? Math.round((val.amount / totalSpent) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const cardBreakdown = Array.from(cardMap.entries())
    .map(([cardLast4, val]) => ({
      cardLast4,
      amount: Math.round(val.amount * 100) / 100,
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
      `SELECT COALESCE(statement_date, substr(email_date, 1, 10)) AS date,
              available_credit AS availableCredit,
              points_balance AS pointsBalance
       FROM synced_emails
       WHERE status = 'success' AND bank = ? AND (available_credit IS NOT NULL OR points_balance IS NOT NULL)
       ORDER BY date ASC
       LIMIT 60`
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
  const where: string[] = ["trans_type NOT LIKE '%还款%'"];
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
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, params.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const sortCol = params.sortBy === "amount" ? "amount" : "trans_date";
  const sortDir = params.sortDir === "asc" ? "ASC" : "DESC";
  const orderSql =
    sortCol === "trans_date"
      ? `ORDER BY trans_date ${sortDir}, COALESCE(trans_time, '00:00:00') ${sortDir}, id ${sortDir}`
      : `ORDER BY amount ${sortDir}, trans_date DESC, id DESC`;

  const aggRow = db
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN trans_type LIKE '%退%' OR trans_type LIKE '%返现%' OR trans_type LIKE '%冲正%' OR amount < 0 THEN -ABS(amount) ELSE amount END), 0) AS totalAmount
       FROM transactions ${whereSql}`
    )
    .get(...args) as { total: number; totalAmount: number };

  const items = db
    .prepare(`SELECT * FROM transactions ${whereSql} ${orderSql} LIMIT ? OFFSET ?`)
    .all(...args, pageSize, offset) as TransactionRecord[];

  const banks = (
    db
      .prepare("SELECT DISTINCT bank FROM transactions WHERE bank IS NOT NULL ORDER BY bank DESC")
      .all() as Array<{ bank: BankCode }>
  ).map((r) => r.bank);

  const categories = (
    db
      .prepare("SELECT DISTINCT category FROM transactions WHERE category IS NOT NULL ORDER BY category")
      .all() as Array<{ category: string }>
  ).map((r) => r.category);

  const channels = (
    db
      .prepare("SELECT DISTINCT channel FROM transactions WHERE channel IS NOT NULL ORDER BY channel")
      .all() as Array<{ channel: string }>
  ).map((r) => r.channel);

  const cards = (
    db
      .prepare("SELECT DISTINCT card_last4 FROM transactions WHERE card_last4 IS NOT NULL ORDER BY card_last4")
      .all() as Array<{ card_last4: string }>
  ).map((r) => r.card_last4);

  return {
    items,
    total: aggRow.total,
    totalAmount: Math.round(aggRow.totalAmount * 100) / 100,
    page,
    pageSize,
    filters: { banks, categories, channels, cards },
  };
}

export function listAllFilteredTransactions(
  params: Omit<TransactionFilterParams, "page" | "pageSize">
): TransactionRecord[] {
  return listTransactions({ ...params, page: 1, pageSize: 5000 }).items;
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
    const newAmount = Math.round(patch.amount * 100) / 100;
    sets.push("amount = ?");
    args.push(newAmount);

    if (
      existing.original_currency &&
      existing.original_currency !== "CNY" &&
      existing.original_amount &&
      existing.original_amount > 0
    ) {
      const rate = Math.round((newAmount / existing.original_amount) * 10000) / 10000;
      sets.push("exchange_rate = ?", "fx_source = ?");
      args.push(rate, "manual");
    }
  }

  if (sets.length > 0) {
    args.push(id);
    db.prepare(`UPDATE transactions SET ${sets.join(", ")} WHERE id = ?`).run(...args);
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

export function createSyncRun(triggerType: string): number {
  const res = getDb()
    .prepare(`INSERT INTO sync_runs (trigger_type, status) VALUES (?, 'running')`)
    .run(triggerType);
  return Number(res.lastInsertRowid);
}

export function finishSyncRun(
  runId: number,
  data: {
    status: "success" | "error";
    emailsFound: number;
    emailsSynced: number;
    transactionsSaved: number;
    log: string;
    usage?: AiUsageStats;
  }
): void {
  const usage = data.usage;
  getDb()
    .prepare(
      `UPDATE sync_runs
       SET status = ?, emails_found = ?, emails_synced = ?, transactions_saved = ?,
           model = ?, input_tokens = ?, output_tokens = ?,
           cache_read_tokens = ?, cache_creation_tokens = ?,
           cost_usd = ?, duration_ms = ?, num_turns = ?,
           log = ?, finished_at = datetime('now', '+8 hours')
       WHERE id = ?`
    )
    .run(
      data.status,
      data.emailsFound,
      data.emailsSynced,
      data.transactionsSaved,
      usage?.model ?? null,
      usage?.inputTokens ?? 0,
      usage?.outputTokens ?? 0,
      usage?.cacheReadTokens ?? 0,
      usage?.cacheCreationTokens ?? 0,
      usage?.costUsd ?? 0,
      usage?.durationMs ?? 0,
      usage?.numTurns ?? 0,
      data.log,
      runId
    );
}

export function listSyncRuns(limit = 20): SyncRunRecord[] {
  return getDb()
    .prepare("SELECT * FROM sync_runs ORDER BY id DESC LIMIT ?")
    .all(limit) as SyncRunRecord[];
}

export function listSyncRunsPage(params?: {
  page?: number;
  pageSize?: number;
}): {
  items: SyncRunRecord[];
  total: number;
  page: number;
  pageSize: number;
} {
  const db = getDb();
  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 8));
  const offset = (page - 1) * pageSize;

  const countRow = db
    .prepare("SELECT COUNT(*) AS total FROM sync_runs")
    .get() as { total: number };

  const items = db
    .prepare(
      `SELECT id, trigger_type, status, emails_found, emails_synced, transactions_saved,
              model, input_tokens, output_tokens, cache_read_tokens, cache_creation_tokens,
              cost_usd, duration_ms, num_turns, NULL AS log, started_at, finished_at
       FROM sync_runs
       ORDER BY id DESC
       LIMIT ? OFFSET ?`
    )
    .all(pageSize, offset) as SyncRunRecord[];

  return {
    items,
    total: countRow.total,
    page,
    pageSize,
  };
}

export function recordAiUsage(data: {
  scene: "sync" | "chat";
  usage: AiUsageStats;
  summary?: string | null;
}): void {
  getDb()
    .prepare(
      `INSERT INTO ai_usage_logs (
         scene, model, input_tokens, output_tokens,
         cache_read_tokens, cache_creation_tokens,
         cost_usd, num_turns, duration_ms, summary
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      data.scene,
      data.usage.model ?? null,
      data.usage.inputTokens,
      data.usage.outputTokens,
      data.usage.cacheReadTokens,
      data.usage.cacheCreationTokens,
      data.usage.costUsd,
      data.usage.numTurns,
      data.usage.durationMs,
      data.summary ?? null
    );
}

export function getAiUsageOverview(recentLimit = 20): AiUsageOverview {
  const db = getDb();
  const agg = db
    .prepare(
      `SELECT
         COUNT(*) AS totalCalls,
         SUM(CASE WHEN scene = 'sync' THEN 1 ELSE 0 END) AS syncCalls,
         SUM(CASE WHEN scene = 'chat' THEN 1 ELSE 0 END) AS chatCalls,
         COALESCE(SUM(input_tokens), 0) AS inputTokens,
         COALESCE(SUM(output_tokens), 0) AS outputTokens,
         COALESCE(SUM(cache_read_tokens), 0) AS cacheReadTokens,
         COALESCE(SUM(cache_creation_tokens), 0) AS cacheCreationTokens,
         COALESCE(SUM(cost_usd), 0) AS totalCostUsd
       FROM ai_usage_logs`
    )
    .get() as {
    totalCalls: number;
    syncCalls: number | null;
    chatCalls: number | null;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheCreationTokens: number;
    totalCostUsd: number;
  };

  const lastSyncRow = db
    .prepare(
      `SELECT model FROM ai_usage_logs
       WHERE scene = 'sync' AND model IS NOT NULL AND model != ''
       ORDER BY id DESC LIMIT 1`
    )
    .get() as { model: string } | undefined;

  const lastChatRow = db
    .prepare(
      `SELECT model FROM ai_usage_logs
       WHERE scene = 'chat' AND model IS NOT NULL AND model != ''
       ORDER BY id DESC LIMIT 1`
    )
    .get() as { model: string } | undefined;

  const recentLogs =
    recentLimit > 0
      ? (db
          .prepare("SELECT * FROM ai_usage_logs ORDER BY id DESC LIMIT ?")
          .all(recentLimit) as AiUsageLogRecord[])
      : [];

  return {
    totals: {
      totalCalls: agg.totalCalls ?? 0,
      syncCalls: agg.syncCalls ?? 0,
      chatCalls: agg.chatCalls ?? 0,
      inputTokens: agg.inputTokens ?? 0,
      outputTokens: agg.outputTokens ?? 0,
      cacheReadTokens: agg.cacheReadTokens ?? 0,
      cacheCreationTokens: agg.cacheCreationTokens ?? 0,
      totalTokens: (agg.inputTokens ?? 0) + (agg.outputTokens ?? 0),
      totalCostUsd: Math.round((agg.totalCostUsd ?? 0) * 1000000) / 1000000,
    },
    lastSyncModel: lastSyncRow?.model ?? null,
    lastChatModel: lastChatRow?.model ?? null,
    recentLogs,
  };
}

export function listAiUsageLogsPage(params?: {
  page?: number;
  pageSize?: number;
  scene?: "all" | "sync" | "chat" | null;
}): {
  items: AiUsageLogRecord[];
  total: number;
  page: number;
  pageSize: number;
} {
  const db = getDb();
  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 8));
  const offset = (page - 1) * pageSize;

  const whereClauses: string[] = [];
  const args: unknown[] = [];
  if (params?.scene === "sync" || params?.scene === "chat") {
    whereClauses.push("scene = ?");
    args.push(params.scene);
  }
  const whereSql =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM ai_usage_logs ${whereSql}`)
    .get(...args) as { total: number };

  const items = db
    .prepare(
      `SELECT * FROM ai_usage_logs ${whereSql}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...args, pageSize, offset) as AiUsageLogRecord[];

  return {
    items,
    total: countRow.total,
    page,
    pageSize,
  };
}

let petDewormingTableEnsured = false;

function ensurePetDewormingTable(db: Database.Database): void {
  if (petDewormingTableEnsured) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS pet_deworming_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pet_name TEXT NOT NULL DEFAULT '妞妞',
      deworm_type TEXT NOT NULL DEFAULT 'both',
      brand TEXT,
      deworm_date TEXT NOT NULL,
      cycle_days INTEGER NOT NULL DEFAULT 30,
      next_due_date TEXT NOT NULL,
      weight_kg REAL,
      note TEXT,
      created_at TEXT DEFAULT (datetime('now', '+8 hours'))
    );
    CREATE INDEX IF NOT EXISTS idx_pet_deworming_date ON pet_deworming_logs(deworm_date DESC, id DESC);

    CREATE TABLE IF NOT EXISTS flash_capsules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      tag TEXT,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      duration_sec INTEGER,
      created_at TEXT DEFAULT (datetime('now', '+8 hours'))
    );
    CREATE INDEX IF NOT EXISTS idx_flash_capsules_started
      ON flash_capsules(started_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_flash_capsules_ended
      ON flash_capsules(ended_at);
  `);
  petDewormingTableEnsured = true;
}

function diffCalendarDays(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split("-").map(Number);
  const [ty, tm, td] = toDate.split("-").map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86400000);
}

function buildTrackStatus(
  latest: PetDewormingRecord | null,
  today: string
): PetDewormingTrackStatus {
  if (!latest) {
    return { latest: null, nextDueDate: null, daysRemaining: null, status: "none" };
  }
  const daysRemaining = diffCalendarDays(today, latest.next_due_date);
  const status =
    daysRemaining < 0 ? "overdue" : daysRemaining <= 7 ? "due_soon" : "ok";
  return {
    latest,
    nextDueDate: latest.next_due_date,
    daysRemaining,
    status,
  };
}

export function listPetDewormingLogs(limit = 50): PetDewormingRecord[] {
  const db = getDb();
  ensurePetDewormingTable(db);
  return db
    .prepare(
      `SELECT * FROM pet_deworming_logs
       ORDER BY deworm_date DESC, id DESC
       LIMIT ?`
    )
    .all(limit) as PetDewormingRecord[];
}

export function getPetDewormingSummary(): PetDewormingSummary {
  const db = getDb();
  ensurePetDewormingTable(db);
  const today = nowChinaDate();

  const externalLatest =
    (db
      .prepare(
        `SELECT * FROM pet_deworming_logs
         WHERE deworm_type IN ('both', 'external')
         ORDER BY deworm_date DESC, id DESC
         LIMIT 1`
      )
      .get() as PetDewormingRecord | undefined) ?? null;

  const internalLatest =
    (db
      .prepare(
        `SELECT * FROM pet_deworming_logs
         WHERE deworm_type IN ('both', 'internal')
         ORDER BY deworm_date DESC, id DESC
         LIMIT 1`
      )
      .get() as PetDewormingRecord | undefined) ?? null;

  const countRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM pet_deworming_logs")
    .get() as { cnt: number };

  const external = buildTrackStatus(externalLatest, today);
  const internal = buildTrackStatus(internalLatest, today);

  const candidates: Array<{
    track: "external" | "internal";
    label: string;
    daysRemaining: number;
    nextDueDate: string;
    status: "due_soon" | "overdue";
  }> = [];

  if (
    (external.status === "due_soon" || external.status === "overdue") &&
    external.daysRemaining !== null &&
    external.nextDueDate
  ) {
    const sameBoth =
      external.latest?.id !== undefined &&
      external.latest.id === internal.latest?.id &&
      external.latest.deworm_type === "both";
    candidates.push({
      track: "external",
      label: sameBoth ? "内外驱虫" : "体外驱虫",
      daysRemaining: external.daysRemaining,
      nextDueDate: external.nextDueDate,
      status: external.status,
    });
  }

  if (
    (internal.status === "due_soon" || internal.status === "overdue") &&
    internal.daysRemaining !== null &&
    internal.nextDueDate &&
    internal.latest?.id !== external.latest?.id
  ) {
    candidates.push({
      track: "internal",
      label: "体内驱虫",
      daysRemaining: internal.daysRemaining,
      nextDueDate: internal.nextDueDate,
      status: internal.status,
    });
  }

  candidates.sort((a, b) => a.daysRemaining - b.daysRemaining);

  return {
    petName: "妞妞",
    today,
    external,
    internal,
    urgent: candidates[0] ?? null,
    totalCount: countRow?.cnt ?? 0,
  };
}

export function createPetDewormingLog(input: {
  petName?: string;
  dewormType: PetDewormingType;
  brand?: string | null;
  dewormDate: string;
  cycleDays: number;
  weightKg?: number | null;
  note?: string | null;
}): PetDewormingRecord {
  const db = getDb();
  ensurePetDewormingTable(db);
  const nextDueDate = shiftDateStr(input.dewormDate, input.cycleDays);

  const info = db
    .prepare(
      `INSERT INTO pet_deworming_logs (
         pet_name, deworm_type, brand, deworm_date, cycle_days, next_due_date, weight_kg, note
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.petName?.trim() || "妞妞",
      input.dewormType,
      input.brand?.trim() || null,
      input.dewormDate,
      input.cycleDays,
      nextDueDate,
      input.weightKg ?? null,
      input.note?.trim() || null
    );

  return db
    .prepare("SELECT * FROM pet_deworming_logs WHERE id = ?")
    .get(Number(info.lastInsertRowid)) as PetDewormingRecord;
}

export function deletePetDewormingLog(id: number): boolean {
  const db = getDb();
  ensurePetDewormingTable(db);
  const res = db.prepare("DELETE FROM pet_deworming_logs WHERE id = ?").run(id);
  return res.changes > 0;
}

let flashCapsulesTableEnsured = false;

function ensureFlashCapsulesTable(db: Database.Database): void {
  if (flashCapsulesTableEnsured) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS flash_capsules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      tag TEXT,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      duration_sec INTEGER,
      created_at TEXT DEFAULT (datetime('now', '+8 hours'))
    );
    CREATE INDEX IF NOT EXISTS idx_flash_capsules_started
      ON flash_capsules(started_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_flash_capsules_ended
      ON flash_capsules(ended_at);
  `);
  flashCapsulesTableEnsured = true;
}

function computeDurationSec(startedAt: string, endedAt: string): number {
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(endedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  return Math.max(0, Math.round((endMs - startMs) / 1000));
}

export function listFlashCapsules(opts?: {
  tag?: string | null;
  limit?: number;
}): FlashCapsuleRecord[] {
  const db = getDb();
  ensureFlashCapsulesTable(db);
  const rawLimit = opts?.limit ?? 100;
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(200, Math.floor(rawLimit)))
    : 100;
  const cleanTag = opts?.tag?.trim() || "";

  if (cleanTag) {
    return db
      .prepare(
        `SELECT * FROM flash_capsules
         WHERE tag = ?
         ORDER BY (ended_at IS NULL) DESC, started_at DESC, id DESC
         LIMIT ?`
      )
      .all(cleanTag, limit) as FlashCapsuleRecord[];
  }

  return db
    .prepare(
      `SELECT * FROM flash_capsules
       ORDER BY (ended_at IS NULL) DESC, started_at DESC, id DESC
       LIMIT ?`
    )
    .all(limit) as FlashCapsuleRecord[];
}

export function getFlashCapsuleSummary(): FlashCapsuleSummary {
  const db = getDb();
  ensureFlashCapsulesTable(db);
  const today = nowChinaDate();

  const active =
    (db
      .prepare(
        `SELECT * FROM flash_capsules
         WHERE ended_at IS NULL
         ORDER BY id DESC
         LIMIT 1`
      )
      .get() as FlashCapsuleRecord | undefined) ?? null;

  const todayRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(duration_sec), 0) AS total_sec
       FROM flash_capsules
       WHERE ended_at IS NOT NULL AND substr(started_at, 1, 10) = ?`
    )
    .get(today) as { cnt: number; total_sec: number } | undefined;

  const totalRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM flash_capsules")
    .get() as { cnt: number } | undefined;

  const tagRows = db
    .prepare(
      `SELECT tag FROM flash_capsules
       WHERE tag IS NOT NULL AND tag != ''
       GROUP BY tag
       ORDER BY MAX(id) DESC
       LIMIT 30`
    )
    .all() as Array<{ tag: string }>;

  return {
    today,
    active,
    todayCount: todayRow?.cnt ?? 0,
    todayDurationSec: todayRow?.total_sec ?? 0,
    totalCount: totalRow?.cnt ?? 0,
    tags: tagRows.map((r) => r.tag),
  };
}

export function createFlashCapsule(input: {
  title: string;
  tag?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
}): FlashCapsuleRecord {
  const db = getDb();
  ensureFlashCapsulesTable(db);

  const startedAt = input.startedAt || nowChinaIso();
  const endedAt = input.endedAt ?? null;
  const cleanTag = input.tag?.trim() || null;

  const run = db.transaction(() => {
    if (endedAt === null) {
      const openRows = db
        .prepare("SELECT id, started_at FROM flash_capsules WHERE ended_at IS NULL")
        .all() as Array<{ id: number; started_at: string }>;
      const finishStmt = db.prepare(
        "UPDATE flash_capsules SET ended_at = ?, duration_sec = ? WHERE id = ?"
      );
      for (const row of openRows) {
        const dur = computeDurationSec(row.started_at, startedAt);
        finishStmt.run(startedAt, dur, row.id);
      }
    }

    const durationSec =
      endedAt !== null ? computeDurationSec(startedAt, endedAt) : null;

    const info = db
      .prepare(
        `INSERT INTO flash_capsules (title, tag, started_at, ended_at, duration_sec)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(input.title.trim(), cleanTag, startedAt, endedAt, durationSec);

    return db
      .prepare("SELECT * FROM flash_capsules WHERE id = ?")
      .get(Number(info.lastInsertRowid)) as FlashCapsuleRecord;
  });

  return run();
}

export function updateFlashCapsule(
  id: number,
  input: {
    title?: string;
    tag?: string | null;
    startedAt?: string;
    endedAt?: string | null;
  }
): FlashCapsuleRecord | null {
  const db = getDb();
  ensureFlashCapsulesTable(db);

  const existing = db
    .prepare("SELECT * FROM flash_capsules WHERE id = ?")
    .get(id) as FlashCapsuleRecord | undefined;
  if (!existing) return null;

  const title =
    input.title !== undefined ? input.title.trim() : existing.title;
  const tag =
    input.tag !== undefined ? input.tag?.trim() || null : existing.tag;
  const startedAt =
    input.startedAt !== undefined ? input.startedAt : existing.started_at;
  const endedAt =
    input.endedAt !== undefined ? input.endedAt : existing.ended_at;

  let durationSec: number | null = null;
  if (endedAt !== null) {
    if (Date.parse(endedAt) < Date.parse(startedAt)) {
      throw new Error("结束时间不能早于开始时间");
    }
    durationSec = computeDurationSec(startedAt, endedAt);
  }

  db.prepare(
    `UPDATE flash_capsules
     SET title = ?, tag = ?, started_at = ?, ended_at = ?, duration_sec = ?
     WHERE id = ?`
  ).run(title, tag, startedAt, endedAt, durationSec, id);

  return db
    .prepare("SELECT * FROM flash_capsules WHERE id = ?")
    .get(id) as FlashCapsuleRecord;
}

export function deleteFlashCapsule(id: number): boolean {
  const db = getDb();
  ensureFlashCapsulesTable(db);
  const res = db.prepare("DELETE FROM flash_capsules WHERE id = ?").run(id);
  return res.changes > 0;
}
