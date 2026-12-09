import { NextResponse } from "next/server";
import { testImapConnection } from "@/lib/mail/qq-imap";

export const dynamic = "force-dynamic";

export async function POST() {
  const result = await testImapConnection();
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
