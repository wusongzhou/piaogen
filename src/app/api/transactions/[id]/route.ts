import { NextRequest, NextResponse } from "next/server";
import { deleteTransaction, updateTransaction } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const txId = Number(id);
    if (!Number.isInteger(txId) || txId <= 0) {
      return NextResponse.json({ error: "无效的交易 ID" }, { status: 400 });
    }

    const body = (await req.json()) as {
      category?: string;
      note?: string | null;
      merchant?: string;
      trans_type?: string;
      amount?: number;
    };

    if (
      body.amount !== undefined &&
      (!Number.isFinite(Number(body.amount)) || Number(body.amount) <= 0)
    ) {
      return NextResponse.json(
        { error: "金额必须为大于 0 的有效数字" },
        { status: 400 }
      );
    }

    const updated = updateTransaction(txId, {
      category: body.category,
      note: body.note,
      merchant: body.merchant,
      trans_type: body.trans_type,
      amount: body.amount !== undefined ? Number(body.amount) : undefined,
    });

    if (!updated) {
      return NextResponse.json({ error: "未找到该笔交易记录" }, { status: 404 });
    }

    return NextResponse.json({ item: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "更新交易记录失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const txId = Number(id);
    if (!Number.isInteger(txId) || txId <= 0) {
      return NextResponse.json({ error: "无效的交易 ID" }, { status: 400 });
    }

    const deleted = deleteTransaction(txId);
    if (!deleted) {
      return NextResponse.json({ error: "未找到该笔交易记录" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "删除交易记录失败" },
      { status: 500 }
    );
  }
}
