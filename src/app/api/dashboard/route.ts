import { NextRequest, NextResponse } from "next/server";
import { getDashboardStats } from "@/lib/db";
import { getEnvReadiness } from "@/lib/env";
import type { BankCode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const daysParam = searchParams.get("days");
    const days = daysParam && daysParam !== "all" ? Number(daysParam) : null;
    const bankParam = searchParams.get("bank");
    const bank: BankCode | "all" =
      bankParam === "cmb" || bankParam === "abc" ? bankParam : "all";

    const stats = getDashboardStats({
      startDate: startDate || null,
      endDate: endDate || null,
      days: Number.isFinite(days) ? days : null,
      bank,
    });

    return NextResponse.json({
      stats,
      env: getEnvReadiness(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "获取仪表盘数据失败" },
      { status: 500 }
    );
  }
}
