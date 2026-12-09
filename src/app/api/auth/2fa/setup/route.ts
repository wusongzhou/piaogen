import { NextResponse } from "next/server";
import { beginTotpSetup, getTotpStatus } from "@/lib/totp";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const status = getTotpStatus();
    if (status.source === "env") {
      return NextResponse.json(
        { error: "当前两步验证由环境变量 APP_TOTP_SECRET 托管" },
        { status: 400 }
      );
    }
    const setup = await beginTotpSetup();
    return NextResponse.json({ ok: true, ...setup });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "生成两步验证二维码失败" },
      { status: 500 }
    );
  }
}
