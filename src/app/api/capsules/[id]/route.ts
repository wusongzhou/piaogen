import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parsePositiveIntId, readJsonBody } from "@/lib/api/params";
import {
  deleteFlashCapsule,
  getFlashCapsuleSummary,
  listFlashCapsules,
  updateFlashCapsule,
} from "@/lib/db";
import { nowChinaIso, parseChinaTimestamp } from "@/lib/time";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  action: z.enum(["finish"]).optional(),
  title: z
    .string()
    .trim()
    .min(1, "事项内容不能为空")
    .max(80, "事项内容最多 80 字")
    .optional(),
  tag: z.string().trim().max(24, "标签最多 24 字").optional().nullable(),
  startedAt: z.string().optional(),
  endedAt: z.string().optional().nullable(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const capsuleId = parsePositiveIntId(id);
    if (!capsuleId) {
      return NextResponse.json({ error: "无效的胶囊 ID" }, { status: 400 });
    }

    const bodyRes = await readJsonBody(req);
    if (!bodyRes.ok) return bodyRes.response;
    const parsed = patchSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "参数格式有误";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    let startedAt: string | undefined;
    if (parsed.data.startedAt !== undefined) {
      const normalized = parseChinaTimestamp(parsed.data.startedAt);
      if (!normalized) {
        return NextResponse.json({ error: "开始时间格式有误" }, { status: 400 });
      }
      startedAt = normalized;
    }

    let endedAt: string | null | undefined = parsed.data.endedAt;
    if (parsed.data.action === "finish" && endedAt === undefined) {
      endedAt = nowChinaIso();
    } else if (typeof endedAt === "string") {
      if (!endedAt.trim()) {
        endedAt = null;
      } else {
        const normalized = parseChinaTimestamp(endedAt);
        if (!normalized) {
          return NextResponse.json({ error: "结束时间格式有误" }, { status: 400 });
        }
        endedAt = normalized;
      }
    }

    const updated = updateFlashCapsule(capsuleId, {
      title: parsed.data.title,
      tag: parsed.data.tag,
      startedAt,
      endedAt,
    });

    if (!updated) {
      return NextResponse.json({ error: "未找到该条胶囊记录" }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      record: updated,
      summary: getFlashCapsuleSummary(),
      records: listFlashCapsules({ limit: 100 }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "更新闪灵胶囊失败";
    const status = message === "结束时间不能早于开始时间" ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const capsuleId = parsePositiveIntId(id);
    if (!capsuleId) {
      return NextResponse.json({ error: "无效的胶囊 ID" }, { status: 400 });
    }

    const deleted = deleteFlashCapsule(capsuleId);
    if (!deleted) {
      return NextResponse.json({ error: "未找到该条胶囊记录" }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      summary: getFlashCapsuleSummary(),
      records: listFlashCapsules({ limit: 100 }),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "删除闪灵胶囊失败" },
      { status: 500 }
    );
  }
}
