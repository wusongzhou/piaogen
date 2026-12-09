import { NextRequest, NextResponse } from "next/server";
import { isSyncRunning, runCmbBillSync } from "@/lib/agent/sync-service";
import { getCronStatus } from "@/lib/cron";
import { getAiUsageOverview, listSyncedEmails, listSyncRuns } from "@/lib/db";
import { getEnvReadiness } from "@/lib/env";
import { nowChinaIso } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({
      running: isSyncRunning(),
      cron: getCronStatus(),
      env: getEnvReadiness(),
      syncedEmails: listSyncedEmails(50),
      syncRuns: listSyncRuns(20),
      aiUsage: getAiUsageOverview(20),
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
