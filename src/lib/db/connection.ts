import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { formatChinaIso } from "@/lib/time";
import type { AppSettings } from "@/lib/types";

declare global {
  var __cmbSqliteDb: Database.Database | undefined;
}

export const DEFAULT_SETTINGS: AppSettings = {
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
  return (
    process.env.SQLITE_DB_PATH || path.join(process.cwd(), "data", "bills.db")
  );
}

function seedDefaultSettings(db: Database.Database): void {
  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)`
  );
  const seedTx = db.transaction(() => {
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      insertSetting.run(k, v);
    }
  });
  seedTx();
}

let appTablesEnsured = false;

/**
 * Idempotently ensure newer tables, columns, and indexes exist (safe across Next.js dev HMR).
 */
export function ensureAppTables(db: Database.Database): void {
  if (appTablesEnsured) return;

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
    CREATE INDEX IF NOT EXISTS idx_pet_deworming_date
      ON pet_deworming_logs(deworm_date DESC, id DESC);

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

  seedDefaultSettings(db);
  appTablesEnsured = true;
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

  const updateStmt = db.prepare(
    `UPDATE synced_emails SET email_date = ? WHERE uid = ?`
  );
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
  `);

  ensureAppTables(db);
  normalizeLegacyUtcEmailDates(db);
}

export function getDb(): Database.Database {
  if (!globalThis.__cmbSqliteDb) {
    const dbPath = getDbPath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new Database(dbPath);
    initSchema(db);
    globalThis.__cmbSqliteDb = db;
  } else {
    ensureAppTables(globalThis.__cmbSqliteDb);
  }
  return globalThis.__cmbSqliteDb;
}

export function checkDbHealth(): boolean {
  const row = getDb().prepare("SELECT 1 AS ok").get() as
    | { ok: number }
    | undefined;
  return row?.ok === 1;
}
