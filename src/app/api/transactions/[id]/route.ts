import { NextRequest, NextResponse } from "next/server";
import { parsePositiveIntId, readJsonBody } from "@/lib/api/params";
import { deleteTransaction, updateTransaction } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const txId = parsePositiveIntId(id);
    if (!txId) {
      return NextResponse.json({ error: "无效的交易 ID" }, { status: 400 });
    }

    const parsed = await readJsonBody<{
      category?: string;
      note?: string | null;
      merchant?: string;
      trans_type?: string;
      amount?: number;
    }>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    let merchant: string | undefined;
    if (body.merchant !== undefined) {
      merchant = String(body.merchant).trim();
      if (!merchant) {
        return NextResponse.json({ error: "商户名称不能为空" }, { status: 400 });
      }
    }

    let category: string | undefined;
    if (body.category !== undefined) {
      category = String(body.category).trim();
      if (!category) {
        return NextResponse.json({ error: "消费分类不能为空" }, { status: 400 });
      }
    }

    let transType: string | undefined;
    if (body.trans_type !== undefined) {
      transType = String(body.trans_type).trim();
      if (!transType) {
        return NextResponse.json({ error: "交易类型不能为空" }, { status: 400 });
      }
    }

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
      category,
      note: body.note,
      merchant,
      trans_type: transType,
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
    const txId = parsePositiveIntId(id);
    if (!txId) {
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
