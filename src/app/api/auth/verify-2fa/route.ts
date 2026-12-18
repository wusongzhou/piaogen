import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  isAuthEnabled,
  MFA_PENDING_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  verifyMfaPendingToken,
} from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  recordFailure,
  resetFailures,
} from "@/lib/rate-limit";
import { verifyTotpOrRecovery } from "@/lib/totp";

export async function POST(req: NextRequest) {
  if (!isAuthEnabled()) {
    return NextResponse.json({ ok: true, authEnabled: false });
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit("verify-2fa", ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `验证码尝试次数过多，请 ${Math.ceil(limit.retryAfterSeconds / 60)} 分钟后再试`,
      },
      { status: 429 }
    );
  }

  const pendingToken = req.cookies.get(MFA_PENDING_COOKIE_NAME)?.value;
  const pendingValid = await verifyMfaPendingToken(pendingToken);
  if (!pendingValid) {
    return NextResponse.json(
      { error: "两步验证会话已过期，请重新输入访问密码" },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      code?: string;
      trustDevice?: boolean;
    };
    const code = typeof body.code === "string" ? body.code : "";
    const trustDevice = Boolean(body.trustDevice);

    const check = verifyTotpOrRecovery(code);
    if (!check.valid) {
      recordFailure("verify-2fa", ip);
      return NextResponse.json(
        { error: "动态验证码或恢复码不正确" },
        { status: 401 }
      );
    }

    resetFailures("verify-2fa", ip);

    const maxAge = trustDevice ? 60 * 60 * 24 * 180 : 60 * 60 * 24 * 7;
    const sessionToken = await createSessionToken(maxAge);
    const secureCookie =
      process.env.NODE_ENV === "production" &&
      process.env.COOKIE_SECURE === "true";

    const res = NextResponse.json({
      ok: true,
      usedRecoveryCode: check.usedRecoveryCode,
      remainingRecoveryCodes: check.remainingRecoveryCodes,
    });

    res.cookies.delete(MFA_PENDING_COOKIE_NAME);
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: secureCookie,
      path: "/",
      maxAge,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "请求参数无效" }, { status: 400 });
  }
}
