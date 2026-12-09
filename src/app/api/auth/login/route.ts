import { NextRequest, NextResponse } from "next/server";
import {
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

  try {
    const body = (await req.json()) as { password?: string };
    const password = typeof body.password === "string" ? body.password : "";

    if (!verifyPassword(password)) {
      recordFailure("login", ip);
      return NextResponse.json({ error: "访问密码不正确" }, { status: 401 });
    }

    resetFailures("login", ip);

    const secureCookie =
      process.env.NODE_ENV === "production" &&
      process.env.COOKIE_SECURE === "true";

    if (isTotpEnabled()) {
      const pendingToken = await createMfaPendingToken(300);
      const res = NextResponse.json({ ok: true, require2fa: true });
      res.cookies.set(MFA_PENDING_COOKIE_NAME, pendingToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: secureCookie,
        path: "/",
        maxAge: 300,
      });
      return res;
    }

    const token = await createSessionToken();
    const res = NextResponse.json({ ok: true, require2fa: false });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: secureCookie,
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "请求参数无效" }, { status: 400 });
  }
}
