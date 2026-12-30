import { NextRequest, NextResponse } from "next/server";
import {
  parseBankFilter,
  parsePositiveIntParam,
} from "@/lib/api/params";
import { createSseResponse } from "@/lib/api/sse";
import { isSyncRunning, runCmbBillSync } from "@/lib/agent/sync-service";
import { getCronStatus } from "@/lib/cron";
import {
  getAiUsageOverview,
  listAiUsageLogsPage,
  listSyncedEmailsPage,
  listSyncRunsPage,
} from "@/lib/db";
import { getEnvReadiness } from "@/lib/env";
import { nowChinaIso } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const section = sp.get("section");

    if (section === "emails") {
      const bank = parseBankFilter(sp.get("bank"));
      const page = parsePositiveIntParam(sp.get("page"), 1);
      const pageSize = parsePositiveIntParam(sp.get("pageSize"), 8);
      return NextResponse.json(listSyncedEmailsPage({ page, pageSize, bank }));
    }

    if (section === "runs") {
      const page = parsePositiveIntParam(sp.get("page"), 1);
      const pageSize = parsePositiveIntParam(sp.get("pageSize"), 8);
      return NextResponse.json(listSyncRunsPage({ page, pageSize }));
    }

    if (section === "aiLogs") {
      const sceneParam = sp.get("scene");
      const scene: "all" | "sync" | "chat" =
        sceneParam === "sync" || sceneParam === "chat" ? sceneParam : "all";
      const page = parsePositiveIntParam(sp.get("page"), 1);
      const pageSize = parsePositiveIntParam(sp.get("pageSize"), 8);
      return NextResponse.json(listAiUsageLogsPage({ page, pageSize, scene }));
    }

    const emailsBank = parseBankFilter(sp.get("emailsBank"));
    const emailsRes = listSyncedEmailsPage({
      page: parsePositiveIntParam(sp.get("emailsPage"), 1),
      pageSize: parsePositiveIntParam(sp.get("emailsPageSize"), 8),
      bank: emailsBank,
    });

    const runsRes = listSyncRunsPage({
      page: parsePositiveIntParam(sp.get("runsPage"), 1),
      pageSize: parsePositiveIntParam(sp.get("runsPageSize"), 8),
    });

    const aiLogsSceneParam = sp.get("aiLogsScene");
    const aiLogsScene: "all" | "sync" | "chat" =
      aiLogsSceneParam === "sync" || aiLogsSceneParam === "chat"
        ? aiLogsSceneParam
        : "all";
    const aiLogsRes = listAiUsageLogsPage({
      page: parsePositiveIntParam(sp.get("aiLogsPage"), 1),
      pageSize: parsePositiveIntParam(sp.get("aiLogsPageSize"), 8),
      scene: aiLogsScene,
    });

    const overview = getAiUsageOverview(0);

    return NextResponse.json({
      running: isSyncRunning(),
      cron: getCronStatus(),
      env: getEnvReadiness(),
      syncedEmails: emailsRes.items,
      syncedEmailsPagination: {
        total: emailsRes.total,
        page: emailsRes.page,
        pageSize: emailsRes.pageSize,
      },
      syncRuns: runsRes.items,
      syncRunsPagination: {
        total: runsRes.total,
        page: runsRes.page,
        pageSize: runsRes.pageSize,
      },
      aiUsage: {
        ...overview,
        recentLogs: aiLogsRes.items,
      },
      aiLogsPagination: {
        total: aiLogsRes.total,
        page: aiLogsRes.page,
        pageSize: aiLogsRes.pageSize,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "获取同步状态失败" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  let body: { days?: number; limit?: number; includeSynced?: boolean } = {};
  try {
    body = (await req.json()) as {
      days?: number;
      limit?: number;
      includeSynced?: boolean;
    };
  } catch {
    body = {};
  }

  return createSseResponse(async (send) => {
    try {
      await runCmbBillSync({
        triggerType: "manual",
        days: body.days,
        limit: body.limit,
        includeSynced: Boolean(body.includeSynced),
        onEvent: (event) => {
          send(event);
        },
      });
    } catch (err) {
      send({
        type: "error",
        message: err instanceof Error ? err.message : "同步失败",
        timestamp: nowChinaIso(),
      });
    }
  });
}
