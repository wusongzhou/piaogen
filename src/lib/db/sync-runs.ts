import type { AiUsageStats, SyncRunRecord } from "@/lib/types";
import { getDb } from "./connection";
import { normalizePagination } from "./pagination";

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
  const { page, pageSize, offset } = normalizePagination(
    params?.page,
    params?.pageSize
  );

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
