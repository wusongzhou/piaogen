import type {
  AiUsageLogRecord,
  AiUsageOverview,
  AiUsageStats,
} from "@/lib/types";
import { getDb } from "./connection";
import { normalizePagination } from "./pagination";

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
  const { page, pageSize, offset } = normalizePagination(
    params?.page,
    params?.pageSize
  );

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
