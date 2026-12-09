export const SESSION_COOKIE_NAME = "cmb_session";
export const MFA_PENDING_COOKIE_NAME = "cmb_mfa_pending";

function getPassword(): string {
  return (process.env.APP_ACCESS_PASSWORD ?? "").trim();
}

export function isAuthEnabled(): boolean {
  return getPassword().length > 0;
}

function getSigningSecret(): string {
  const customSecret = (process.env.APP_SESSION_SECRET ?? "").trim();
  if (customSecret) return customSecret;
  return `cmb-steward-key::${getPassword()}`;
}

async function computeHmacHex(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function verifyPassword(candidate: string): boolean {
  const expected = getPassword();
  if (!expected) return true;
  return timingSafeEqualStr(candidate, expected);
}

export async function createSessionToken(ttlSeconds = 60 * 60 * 24 * 7): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `v1.${exp}`;
  const sig = await computeHmacHex(payload, getSigningSecret());
  return `${payload}.${sig}`;
}

export async function verifySessionToken(token: string | undefined | null): Promise<boolean> {
  if (!isAuthEnabled()) return true;
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [version, expStr, sig] = parts;
  if (version !== "v1") return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expectedSig = await computeHmacHex(`${version}.${expStr}`, getSigningSecret());
  return timingSafeEqualStr(sig, expectedSig);
}

export async function createMfaPendingToken(ttlSeconds = 300): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `mfa1.${exp}`;
  const sig = await computeHmacHex(payload, getSigningSecret());
  return `${payload}.${sig}`;
}

export async function verifyMfaPendingToken(token: string | undefined | null): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [version, expStr, sig] = parts;
  if (version !== "mfa1") return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expectedSig = await computeHmacHex(`${version}.${expStr}`, getSigningSecret());
  return timingSafeEqualStr(sig, expectedSig);
}
