import { NextRequest, NextResponse } from "next/server";
import { readJsonBody } from "@/lib/api/params";
import {
  buildAuthCookieOptions,
  createMfaPendingToken,
  createSessionToken,
  isAuthEnabled,
  MFA_PENDING_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  recordFailure,
  resetFailures,
} from "@/lib/rate-limit";
import { isTotpEnabled } from "@/lib/totp";

export async function POST(req: NextRequest) {
  if (!isAuthEnabled()) {
    return NextResponse.json({ ok: true, authEnabled: false, require2fa: false });
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit("login", ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `尝试次数过多，请 ${Math.ceil(limit.retryAfterSeconds / 60)} 分钟后再试`,
      },
      { status: 429 }
    );
  }

  const parsed = await readJsonBody<{ password?: string }>(req);
  if (!parsed.ok) return parsed.response;
  const password = typeof parsed.data.password === "string" ? parsed.data.password : "";

  if (!verifyPassword(password)) {
    recordFailure("login", ip);
    return NextResponse.json({ error: "访问密码不正确" }, { status: 401 });
  }

  resetFailures("login", ip);

  if (isTotpEnabled()) {
    const pendingToken = await createMfaPendingToken(300);
    const res = NextResponse.json({ ok: true, require2fa: true });
    res.cookies.set(
      MFA_PENDING_COOKIE_NAME,
      pendingToken,
      buildAuthCookieOptions(300)
    );
    return res;
  }

  const token = await createSessionToken();
  const res = NextResponse.json({ ok: true, require2fa: false });
  res.cookies.set(
    SESSION_COOKIE_NAME,
    token,
    buildAuthCookieOptions(60 * 60 * 24 * 7)
  );
  return res;
}
