import { NextResponse } from "next/server";
import { isAuthEnabled } from "@/lib/auth";
import { getTotpStatus } from "@/lib/totp";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ...getTotpStatus(),
    authPasswordEnabled: isAuthEnabled(),
  });
}
