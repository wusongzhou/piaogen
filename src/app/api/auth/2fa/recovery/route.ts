import { NextRequest, NextResponse } from "next/server";
import { regenerateRecoveryCodes } from "@/lib/totp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { code?: string };
    const code = typeof body.code === "string" ? body.code : "";
    const res = regenerateRecoveryCodes(code);
    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || "重新生成恢复码失败" },
        { status: 400 }
      );
    }
    return NextResponse.json({ ok: true, recoveryCodes: res.recoveryCodes });
  } catch {
    return NextResponse.json({ error: "请求参数无效" }, { status: 400 });
  }
}
