import { NextResponse } from "next/server";
import { checkDbHealth } from "@/lib/db";
import { nowChinaIso } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const dbOk = checkDbHealth();
    return NextResponse.json({
      ok: dbOk,
      db: dbOk ? "ok" : "error",
      time: nowChinaIso(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        db: "error",
        error: err instanceof Error ? err.message : "Database error",
      },
      { status: 500 }
    );
  }
}
