import { NextRequest, NextResponse } from "next/server";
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
import type { BankCode } from "@/lib/types";

export const dynamic = "force-dynamic";

function parsePositiveInt(raw: string | null, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const section = sp.get("section");

    if (section === "emails") {
      const bankParam = sp.get("bank");
      const bank: BankCode | "all" =
        bankParam === "cmb" || bankParam === "abc" ? bankParam : "all";
      const page = parsePositiveInt(sp.get("page"), 1);
      const pageSize = parsePositiveInt(sp.get("pageSize"), 8);
      return NextResponse.json(listSyncedEmailsPage({ page, pageSize, bank }));
    }

    if (section === "runs") {
      const page = parsePositiveInt(sp.get("page"), 1);
      const pageSize = parsePositiveInt(sp.get("pageSize"), 8);
      return NextResponse.json(listSyncRunsPage({ page, pageSize }));
    }

    if (section === "aiLogs") {
      const sceneParam = sp.get("scene");
      const scene: "all" | "sync" | "chat" =
        sceneParam === "sync" || sceneParam === "chat" ? sceneParam : "all";
      const page = parsePositiveInt(sp.get("page"), 1);
      const pageSize = parsePositiveInt(sp.get("pageSize"), 8);
      return NextResponse.json(listAiUsageLogsPage({ page, pageSize, scene }));
    }

    const emailsBankParam = sp.get("emailsBank");
    const emailsBank: BankCode | "all" =
      emailsBankParam === "cmb" || emailsBankParam === "abc"
        ? emailsBankParam
        : "all";
    const emailsRes = listSyncedEmailsPage({
      page: parsePositiveInt(sp.get("emailsPage"), 1),
      pageSize: parsePositiveInt(sp.get("emailsPageSize"), 8),
      bank: emailsBank,
    });

    const runsRes = listSyncRunsPage({
      page: parsePositiveInt(sp.get("runsPage"), 1),
      pageSize: parsePositiveInt(sp.get("runsPageSize"), 8),
    });

    const aiLogsSceneParam = sp.get("aiLogsScene");
    const aiLogsScene: "all" | "sync" | "chat" =
      aiLogsSceneParam === "sync" || aiLogsSceneParam === "chat"
        ? aiLogsSceneParam
        : "all";
    const aiLogsRes = listAiUsageLogsPage({
      page: parsePositiveInt(sp.get("aiLogsPage"), 1),
      pageSize: parsePositiveInt(sp.get("aiLogsPageSize"), 8),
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

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          // client disconnected
        }
      };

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
      } finally {
        try {
          controller.close();
        } catch {
          // ignore
        }
      }
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
