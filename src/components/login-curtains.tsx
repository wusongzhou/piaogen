"use client";

import { useEffect, useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "motion/react";

/**
 * Persistent route-level ink curtain coordinating the login -> dashboard
 * transition inside RootLayout so loading.tsx never flashes between routes.
 */

const PANEL_COLOR = "#141413";
const PANEL_EASE = [0.76, 0, 0.24, 1] as const;
export const EXIT_PANEL_DURATION = 0.45;
export const REVEAL_PANEL_DURATION = 0.58;
const HOLDING_FALLBACK_MS = 2500;

type CurtainPhase = "idle" | "covering" | "holding" | "revealing";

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

function finishRevealing(runId: number): void {
  if (state.runId !== runId || state.phase !== "revealing") return;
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
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, []);

  return null;
}
