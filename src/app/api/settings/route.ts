import { NextRequest, NextResponse } from "next/server";
import cron from "node-cron";
import { readJsonBody } from "@/lib/api/params";
import { getCronStatus, reloadCronScheduler } from "@/lib/cron";
import { getAiUsageOverview, getSettings, updateSettings } from "@/lib/db";
import type { AppSettings } from "@/lib/types";
import { getEnvReadiness } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    settings: getSettings(),
    cron: getCronStatus(),
    env: getEnvReadiness(),
    aiUsage: getAiUsageOverview(20),
  });
}

export async function PUT(req: NextRequest) {
  try {
    const parsed = await readJsonBody<Partial<AppSettings>>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (
      body.cron_expression !== undefined &&
      !cron.validate(body.cron_expression.trim())
    ) {
      return NextResponse.json(
        { error: `Cron 表达式无效：${body.cron_expression}` },
        { status: 400 }
      );
    }

    if (body.default_sync_days !== undefined) {
      const days = Number(body.default_sync_days);
      if (!Number.isInteger(days) || days < 1 || days > 365) {
        return NextResponse.json(
          { error: "默认回溯天数必须在 1 到 365 之间" },
          { status: 400 }
        );
      }
    }

    if (body.abc_sync_days !== undefined) {
      const abcDays = Number(body.abc_sync_days);
      if (!Number.isInteger(abcDays) || abcDays < 1 || abcDays > 365) {
        return NextResponse.json(
          { error: "农行月账单回溯天数必须在 1 到 365 之间" },
          { status: 400 }
        );
      }
    }

    if (
      (body.sync_model !== undefined && body.sync_model.trim().length > 120) ||
      (body.chat_model !== undefined && body.chat_model.trim().length > 120)
    ) {
      return NextResponse.json(
        { error: "模型 ID 长度不能超过 120 个字符" },
        { status: 400 }
      );
    }

    const updated = updateSettings({
      ...(body.cron_enabled !== undefined
        ? { cron_enabled: String(body.cron_enabled) }
        : {}),
      ...(body.cron_expression !== undefined
        ? { cron_expression: body.cron_expression.trim() }
        : {}),
      ...(body.default_sync_days !== undefined
        ? { default_sync_days: String(Number(body.default_sync_days)) }
        : {}),
      ...(body.mail_sender !== undefined
        ? { mail_sender: body.mail_sender.trim() }
        : {}),
      ...(body.mail_subject !== undefined
        ? { mail_subject: body.mail_subject.trim() }
        : {}),
      ...(body.cmb_enabled !== undefined
        ? { cmb_enabled: String(body.cmb_enabled) }
        : {}),
      ...(body.abc_enabled !== undefined
        ? { abc_enabled: String(body.abc_enabled) }
        : {}),
      ...(body.abc_mail_sender !== undefined
        ? { abc_mail_sender: body.abc_mail_sender.trim() }
        : {}),
      ...(body.abc_mail_subject !== undefined
        ? { abc_mail_subject: body.abc_mail_subject.trim() }
        : {}),
      ...(body.abc_sync_days !== undefined
        ? { abc_sync_days: String(Number(body.abc_sync_days)) }
        : {}),
      ...(body.sync_model !== undefined
        ? { sync_model: body.sync_model.trim() }
        : {}),
      ...(body.chat_model !== undefined
        ? { chat_model: body.chat_model.trim() }
        : {}),
    });

    reloadCronScheduler();

    return NextResponse.json({
      settings: updated,
      cron: getCronStatus(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "保存配置失败" },
      { status: 500 }
    );
  }
}
