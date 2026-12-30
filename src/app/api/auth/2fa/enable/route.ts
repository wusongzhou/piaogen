import { NextRequest, NextResponse } from "next/server";
import { readJsonBody } from "@/lib/api/params";
import { confirmEnableTotp } from "@/lib/totp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const parsed = await readJsonBody<{ code?: string }>(req);
  if (!parsed.ok) return parsed.response;
  const code = typeof parsed.data.code === "string" ? parsed.data.code : "";
  const res = confirmEnableTotp(code);
  if (!res.ok) {
    return NextResponse.json(
      { error: res.error || "启用失败" },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true, recoveryCodes: res.recoveryCodes });
}
