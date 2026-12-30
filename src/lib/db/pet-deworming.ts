import { diffCalendarDays, nowChinaDate, shiftDateStr } from "@/lib/time";
import type {
  PetDewormingRecord,
  PetDewormingSummary,
  PetDewormingTrackStatus,
  PetDewormingType,
} from "@/lib/types";
import { getDb } from "./connection";

function buildTrackStatus(
  latest: PetDewormingRecord | null,
  today: string
): PetDewormingTrackStatus {
  if (!latest) {
    return {
      latest: null,
      nextDueDate: null,
      daysRemaining: null,
      status: "none",
    };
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
  return getDb()
    .prepare(
      `SELECT * FROM pet_deworming_logs
       ORDER BY deworm_date DESC, id DESC
       LIMIT ?`
    )
    .all(limit) as PetDewormingRecord[];
}

export function getPetDewormingSummary(): PetDewormingSummary {
  const db = getDb();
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
  const res = getDb()
    .prepare("DELETE FROM pet_deworming_logs WHERE id = ?")
    .run(id);
  return res.changes > 0;
}
