"use client";

import { useEffect, useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "motion/react";
import { BrandMark } from "@/components/brand-mark";

/**
 * Persistent route-level curtain coordinating:
 * 1) login -> dashboard ink-panel handoff inside RootLayout
 * 2) Capacitor Android app & Desktop PWA cold-launch warm paper reveal from the splash screen
 */

const PANEL_COLOR = "#141413";
const PANEL_EASE = [0.76, 0, 0.24, 1] as const;
export const EXIT_PANEL_DURATION = 0.45;
export const REVEAL_PANEL_DURATION = 0.58;
const PWA_REVEAL_DURATION = 0.52;
const PWA_REVEAL_DELAY = 0.08;
const HOLDING_FALLBACK_MS = 2500;
const SESSION_ENTERED_KEY = "piaogen:pwa-entered";

type CurtainPhase =
  | "idle"
  | "covering"
  | "holding"
  | "revealing"
  | "pwa-revealing";

interface CurtainState {
  runId: number;
  phase: CurtainPhase;
}

const SERVER_SNAPSHOT: CurtainState = { runId: 0, phase: "idle" };

let state: CurtainState = SERVER_SNAPSHOT;
let onCoveredCallback: (() => void) | null = null;
let dashboardReady = false;
let fallbackTimer: number | null = null;
const listeners = new Set<() => void>();

function emitChange(): void {
  for (const listener of listeners) listener();
}

function clearFallbackTimer(): void {
  if (fallbackTimer !== null) {
    window.clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }
}

function markSessionEntered(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_ENTERED_KEY, "1");
  } catch {
    // Ignore private-browsing storage restrictions.
  }
}

function isAppShellMode(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as Window & {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  const isCapacitor =
    win.Capacitor?.isNativePlatform?.() === true ||
    navigator.userAgent.includes("PiaogenApp");
  const isDesktopPwa =
    !/Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent) &&
    window.matchMedia("(display-mode: standalone)").matches;
  return isCapacitor || isDesktopPwa;
}

function subscribeCurtain(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getCurtainSnapshot(): CurtainState {
  return state;
}

function getCurtainServerSnapshot(): CurtainState {
  return SERVER_SNAPSHOT;
}

/** Start covering the screen from bottom to top, then invoke `onCovered`. */
export function startLoginCurtain(onCovered: () => void): void {
  clearFallbackTimer();
  markSessionEntered();
  dashboardReady = false;
  onCoveredCallback = onCovered;
  state = { runId: state.runId + 1, phase: "covering" };
  emitChange();
}

function finishCovering(runId: number): void {
  if (state.runId !== runId || state.phase !== "covering") return;

  const callback = onCoveredCallback;
  onCoveredCallback = null;
  callback?.();

  if (dashboardReady) {
    state = { runId, phase: "revealing" };
    emitChange();
    return;
  }

  state = { runId, phase: "holding" };
  emitChange();

  if (typeof window !== "undefined") {
    fallbackTimer = window.setTimeout(() => {
      if (state.runId === runId && state.phase === "holding") {
        fallbackTimer = null;
        state = { runId, phase: "revealing" };
        emitChange();
      }
    }, HOLDING_FALLBACK_MS);
  }
}

function notifyDashboardMounted(): void {
  if (state.phase === "covering") {
    dashboardReady = true;
    return;
  }
  if (state.phase === "holding") {
    clearFallbackTimer();
    state = { runId: state.runId, phase: "revealing" };
    emitChange();
  }
}

function triggerPwaLaunchReveal(): void {
  if (typeof window === "undefined") return;
  if (state.phase !== "idle") return;
  if (!isAppShellMode()) return;
  try {
    if (window.sessionStorage.getItem(SESSION_ENTERED_KEY) === "1") {
      return;
    }
  } catch {
    // Ignore storage read failures and still proceed once in memory.
  }
  markSessionEntered();
  state = { runId: state.runId + 1, phase: "pwa-revealing" };
  emitChange();
}

function finishRevealing(runId: number): void {
  if (
    state.runId !== runId ||
    (state.phase !== "revealing" && state.phase !== "pwa-revealing")
  ) {
    return;
  }
  clearFallbackTimer();
  dashboardReady = false;
  state = { runId, phase: "idle" };
  emitChange();
}

/** Mounted once in RootLayout so the ink panel persists across route changes. */
export function RouteCurtainHost() {
  const reduced = useReducedMotion() ?? false;
  const curtain = useSyncExternalStore(
    subscribeCurtain,
    getCurtainSnapshot,
    getCurtainServerSnapshot
  );

  if (reduced || curtain.phase === "idle") return null;

  if (curtain.phase === "pwa-revealing") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
      >
        <motion.div
          key={`pwa-${curtain.runId}`}
          className="absolute inset-0 flex flex-col items-center justify-center bg-background will-change-transform"
          initial={{ y: "0%" }}
          animate={{ y: "-100%" }}
          transition={{
            duration: PWA_REVEAL_DURATION,
            delay: PWA_REVEAL_DELAY,
            ease: PANEL_EASE,
          }}
          onAnimationComplete={() => finishRevealing(curtain.runId)}
        >
          <div className="flex flex-col items-center gap-3">
            <BrandMark className="size-12 drop-shadow-[0_6px_14px_rgba(20,20,19,0.14)]" />
            <span className="font-serif text-2xl font-medium tracking-tight text-foreground">
              票根
            </span>
          </div>
          <span className="absolute inset-x-0 bottom-0 h-[2px] bg-brand" />
        </motion.div>
      </div>
    );
  }

  const isRevealing = curtain.phase === "revealing";

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] overflow-hidden ${
        isRevealing ? "pointer-events-none" : ""
      }`}
    >
      <motion.div
        key={curtain.runId}
        className="absolute inset-0 will-change-transform"
        style={{ backgroundColor: PANEL_COLOR }}
        initial={{ y: "100%" }}
        animate={{ y: isRevealing ? "-100%" : "0%" }}
        transition={{
          duration: isRevealing ? REVEAL_PANEL_DURATION : EXIT_PANEL_DURATION,
          ease: PANEL_EASE,
        }}
        onAnimationComplete={() => {
          if (curtain.phase === "covering") {
            finishCovering(curtain.runId);
          } else if (curtain.phase === "revealing") {
            finishRevealing(curtain.runId);
          }
        }}
      >
        <span className="absolute inset-x-0 top-0 h-[3px] bg-brand" />
        <span className="absolute inset-x-0 bottom-0 h-[3px] bg-brand" />
      </motion.div>
    </div>
  );
}

/** Mounted on the dashboard: signals RouteCurtainHost after the first paint. */
export function RouteCurtainReveal() {
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        notifyDashboardMounted();
        triggerPwaLaunchReveal();
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, []);

  return null;
}
