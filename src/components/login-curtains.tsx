"use client";

import { useEffect, useSyncExternalStore } from "react";
import { animate, motion, useReducedMotion } from "motion/react";

/**
 * Login intro building blocks: an emblem that draws itself, a masked title
 * reveal, and a single warm "ink panel" that wipes the page for the
 * login 鈫?dashboard hand-off.
 */

const PANEL_COLOR = "#141413";
const PANEL_EASE = [0.76, 0, 0.24, 1] as const;
export const EXIT_PANEL_DURATION = 0.6;
export const REVEAL_PANEL_DURATION = 0.7;

const SESSION_REVEAL_KEY = "piaogen:pending-curtain-reveal";
const revealListeners = new Set<() => void>();
let pendingRevealMemory = false;

function subscribePendingReveal(callback: () => void): () => void {
  revealListeners.add(callback);
  return () => {
    revealListeners.delete(callback);
  };
}

function getPendingRevealSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  if (pendingRevealMemory) return true;
  try {
    return window.sessionStorage.getItem(SESSION_REVEAL_KEY) === "1";
  } catch {
    return false;
  }
}

function getPendingRevealServerSnapshot(): boolean {
  return false;
}

/** Queue the panel retract to run when the dashboard mounts. */
export function queueRouteCurtainReveal(): void {
  pendingRevealMemory = true;
  try {
    window.sessionStorage.setItem(SESSION_REVEAL_KEY, "1");
  } catch {
    // ignore storage errors
  }
  for (const listener of revealListeners) listener();
}

function clearRouteCurtainReveal(): void {
  pendingRevealMemory = false;
  try {
    window.sessionStorage.removeItem(SESSION_REVEAL_KEY);
  } catch {
    // ignore storage errors
  }
  for (const listener of revealListeners) listener();
}

function InkPanel({ mode }: { mode: "cover" | "reveal" }) {
  const isCover = mode === "cover";
  return (
    <motion.div
      className={`absolute inset-0 ${isCover ? "origin-bottom" : "origin-top"}`}
      style={{ backgroundColor: PANEL_COLOR }}
      initial={{ scaleY: isCover ? 0 : 1.02 }}
      animate={{ scaleY: isCover ? 1.02 : 0 }}
      transition={{
        duration: isCover ? EXIT_PANEL_DURATION : REVEAL_PANEL_DURATION,
        ease: PANEL_EASE,
      }}
    >
      <span className="absolute inset-x-0 top-0 h-[3px] bg-brand" />
    </motion.div>
  );
}

/** Full-screen ink panel that rises from the bottom, then calls `onCovered`. */
export function ExitPanel({
  active,
  onCovered,
}: {
  active: boolean;
  onCovered: () => void;
}) {
  useEffect(() => {
    if (!active) return;
    const controls = animate(0, 1, {
      duration: EXIT_PANEL_DURATION + 0.05,
      ease: "linear",
      onComplete: onCovered,
    });
    return () => controls.stop();
  }, [active, onCovered]);

  if (!active) return null;
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-50 overflow-hidden"
    >
      <InkPanel mode="cover" />
    </div>
  );
}

/** Mounted on the dashboard: retracts the ink panel upward after login. */
export function RouteCurtainReveal() {
  const reduced = useReducedMotion() ?? false;
  const pending = useSyncExternalStore(
    subscribePendingReveal,
    getPendingRevealSnapshot,
    getPendingRevealServerSnapshot
  );

  useEffect(() => {
    if (!pending) return;
    const controls = animate(0, 1, {
      duration: reduced ? 0.01 : REVEAL_PANEL_DURATION,
      ease: "linear",
      onComplete: clearRouteCurtainReveal,
    });
    return () => controls.stop();
  }, [pending, reduced]);

  if (reduced || !pending) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
    >
      <InkPanel mode="reveal" />
    </div>
  );
}
