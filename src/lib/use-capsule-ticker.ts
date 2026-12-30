"use client";

import { useCallback, useSyncExternalStore } from "react";

function getClientNowSec(): number {
  return Math.floor(Date.now() / 1000);
}

function getServerNowSec(): number | null {
  return null;
}

/**
 * Hydration-safe 1-second ticker returning elapsed seconds since `startedAtIso`.
 * Returns `null` during SSR (and when `startedAtIso` is null) to avoid hydration mismatches.
 */
export function useElapsedSeconds(startedAtIso: string | null): number | null {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!startedAtIso) return () => {};
      const timer = window.setInterval(onStoreChange, 1000);
      return () => window.clearInterval(timer);
    },
    [startedAtIso]
  );

  const nowSec = useSyncExternalStore(
    subscribe,
    getClientNowSec,
    getServerNowSec
  );

  if (nowSec === null || !startedAtIso) return null;
  const startMs = Date.parse(startedAtIso);
  if (!Number.isFinite(startMs)) return null;
  return Math.max(0, nowSec - Math.floor(startMs / 1000));
}

export function formatTimerClock(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return "--:--";
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDurationLabel(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return "--";
  const safe = Math.max(0, Math.round(sec));
  if (safe < 60) return `${safe}秒`;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h === 0) return `${m}分钟`;
  return m === 0 ? `${h}小时` : `${h}小时${m}分`;
}
