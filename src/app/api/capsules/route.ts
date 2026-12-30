import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readJsonBody } from "@/lib/api/params";
import {
  createFlashCapsule,
  getFlashCapsuleSummary,
  listFlashCapsules,
} from "@/lib/db";
import { nowChinaIso, parseChinaTimestamp } from "@/lib/time";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "请输入事项内容")
    .max(80, "事项内容最多 80 字"),
  tag: z.string().trim().max(24, "标签最多 24 字").optional().nullable(),
  startedAt: z.string().optional().nullable(),
  endedAt: z.string().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const tag = req.nextUrl.searchParams.get("tag");
    const limitParam = req.nextUrl.searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : 100;

    return NextResponse.json({
      summary: getFlashCapsuleSummary(),
      records: listFlashCapsules({
        tag: tag?.trim() || null,
        limit: Number.isFinite(limit) ? limit : 100,
      }),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "读取闪灵胶囊失败" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const bodyRes = await readJsonBody(req);
    if (!bodyRes.ok) return bodyRes.response;
    const parsed = createSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "参数格式有误";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    let startedAt = nowChinaIso();
    if (parsed.data.startedAt && parsed.data.startedAt.trim()) {
      const normalized = parseChinaTimestamp(parsed.data.startedAt);
      if (!normalized) {
        return NextResponse.json({ error: "开始时间格式有误" }, { status: 400 });
      }
      startedAt = normalized;
    }

    let endedAt: string | null = null;
    if (parsed.data.endedAt && parsed.data.endedAt.trim()) {
      const normalized = parseChinaTimestamp(parsed.data.endedAt);
      if (!normalized) {
        return NextResponse.json({ error: "结束时间格式有误" }, { status: 400 });
      }
      endedAt = normalized;
    }

    if (endedAt !== null && Date.parse(endedAt) < Date.parse(startedAt)) {
      return NextResponse.json(
        { error: "结束时间不能早于开始时间" },
        { status: 400 }
      );
    }

    const record = createFlashCapsule({
      title: parsed.data.title,
      tag: parsed.data.tag ?? null,
      startedAt,
      endedAt,
    });

    return NextResponse.json(
      {
        ok: true,
        record,
        summary: getFlashCapsuleSummary(),
        records: listFlashCapsules({ limit: 100 }),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "保存闪灵胶囊失败" },
      { status: 500 }
    );
  }
}
