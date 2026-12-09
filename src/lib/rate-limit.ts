import type { NextRequest } from "next/server";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 5;

declare global {
  var __piaogenRateLimits: Map<string, number[]> | undefined;
}

function getStore(): Map<string, number[]> {
  if (!globalThis.__piaogenRateLimits) {
    globalThis.__piaogenRateLimits = new Map();
  }
  return globalThis.__piaogenRateLimits;
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

function pruneTimestamps(key: string, now: number): number[] {
  const store = getStore();
  const list = (store.get(key) ?? []).filter((ts) => now - ts < WINDOW_MS);
  if (list.length === 0) {
    store.delete(key);
  } else {
    store.set(key, list);
  }
  return list;
}

export function checkRateLimit(
  bucket: "login" | "verify-2fa",
  ip: string
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const recent = pruneTimestamps(key, now);
  if (recent.length < MAX_FAILURES) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const oldest = recent[0] ?? now;
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((WINDOW_MS - (now - oldest)) / 1000)
  );
  return { allowed: false, retryAfterSeconds };
}

export function recordFailure(bucket: "login" | "verify-2fa", ip: string): void {
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const recent = pruneTimestamps(key, now);
  recent.push(now);
  getStore().set(key, recent);
}

export function resetFailures(bucket: "login" | "verify-2fa", ip: string): void {
  getStore().delete(`${bucket}:${ip}`);
}
