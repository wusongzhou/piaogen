import { nowChinaDate, nowChinaIso } from "@/lib/time";
import type { FlashCapsuleRecord, FlashCapsuleSummary } from "@/lib/types";
import { getDb } from "./connection";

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

  const run = db.transaction(() => {
    if (endedAt === null) {
      const finishTime = nowChinaIso();
      const openRows = db
        .prepare(
          "SELECT id, started_at FROM flash_capsules WHERE ended_at IS NULL AND id != ?"
        )
        .all(id) as Array<{ id: number; started_at: string }>;
      const finishStmt = db.prepare(
        "UPDATE flash_capsules SET ended_at = ?, duration_sec = ? WHERE id = ?"
      );
      for (const row of openRows) {
        const dur = computeDurationSec(row.started_at, finishTime);
        finishStmt.run(finishTime, dur, row.id);
      }
    }

    db.prepare(
      `UPDATE flash_capsules
       SET title = ?, tag = ?, started_at = ?, ended_at = ?, duration_sec = ?
       WHERE id = ?`
    ).run(title, tag, startedAt, endedAt, durationSec, id);

    return db
      .prepare("SELECT * FROM flash_capsules WHERE id = ?")
      .get(id) as FlashCapsuleRecord;
  });

  return run();
}

export function deleteFlashCapsule(id: number): boolean {
  const res = getDb()
    .prepare("DELETE FROM flash_capsules WHERE id = ?")
    .run(id);
  return res.changes > 0;
}
