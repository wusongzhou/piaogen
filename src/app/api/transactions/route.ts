import { NextRequest, NextResponse } from "next/server";
import {
  parsePositiveIntParam,
  parseTransactionFilterParams,
} from "@/lib/api/params";
import { listTransactions } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const result = listTransactions({
      ...parseTransactionFilterParams(sp),
      page: parsePositiveIntParam(sp.get("page"), 1),
      pageSize: parsePositiveIntParam(sp.get("pageSize"), 25),
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "查询交易记录失败" },
      { status: 500 }
    );
  }
}
