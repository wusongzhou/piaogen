import { NextRequest, NextResponse } from "next/server";
import { parsePositiveIntId } from "@/lib/api/params";
import {
  deletePetDewormingLog,
  getPetDewormingSummary,
  listPetDewormingLogs,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const logId = parsePositiveIntId(id);
    if (!logId) {
      return NextResponse.json({ error: "无效的记录 ID" }, { status: 400 });
    }

    const deleted = deletePetDewormingLog(logId);
    if (!deleted) {
      return NextResponse.json({ error: "未找到该条驱虫记录" }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      summary: getPetDewormingSummary(),
      records: listPetDewormingLogs(50),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "删除驱虫记录失败" },
      { status: 500 }
    );
  }
}
