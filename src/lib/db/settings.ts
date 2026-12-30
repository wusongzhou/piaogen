import type { AppSettings } from "@/lib/types";
import { DEFAULT_SETTINGS, getDb } from "./connection";

export function getSettings(): AppSettings {
  const rows = getDb()
    .prepare("SELECT key, value FROM app_settings")
    .all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    cron_enabled: map.get("cron_enabled") ?? DEFAULT_SETTINGS.cron_enabled,
    cron_expression:
      map.get("cron_expression") ?? DEFAULT_SETTINGS.cron_expression,
    default_sync_days:
      map.get("default_sync_days") ?? DEFAULT_SETTINGS.default_sync_days,
    mail_sender: map.get("mail_sender") ?? DEFAULT_SETTINGS.mail_sender,
    mail_subject: map.get("mail_subject") ?? DEFAULT_SETTINGS.mail_subject,
    cmb_enabled: map.get("cmb_enabled") ?? DEFAULT_SETTINGS.cmb_enabled,
    abc_enabled: map.get("abc_enabled") ?? DEFAULT_SETTINGS.abc_enabled,
    abc_mail_sender:
      map.get("abc_mail_sender") ?? DEFAULT_SETTINGS.abc_mail_sender,
    abc_mail_subject:
      map.get("abc_mail_subject") ?? DEFAULT_SETTINGS.abc_mail_subject,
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
