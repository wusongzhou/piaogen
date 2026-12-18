import { NextRequest, NextResponse } from "next/server";
import { listTransactions } from "@/lib/db";
import type { BankCode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const bankParam = sp.get("bank");
    const bank: BankCode | "all" =
      bankParam === "cmb" || bankParam === "abc" ? bankParam : "all";
    const result = listTransactions({
      startDate: sp.get("startDate"),
      endDate: sp.get("endDate"),
      bank,
      category: sp.get("category"),
      channel: sp.get("channel"),
      cardLast4: sp.get("cardLast4"),
      keyword: sp.get("keyword"),
      page: Number(sp.get("page") || "1") || 1,
      pageSize: Number(sp.get("pageSize") || "25") || 25,
      sortBy: sp.get("sortBy") === "amount" ? "amount" : "trans_date",
      sortDir: sp.get("sortDir") === "asc" ? "asc" : "desc",
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "查询交易记录失败" },
      { status: 500 }
    );
  }
}
