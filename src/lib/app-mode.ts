"use client";

import { useSyncExternalStore } from "react";

interface AppShellWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
  };
}

interface StandaloneNavigator extends Navigator {
  standalone?: boolean;
}

/**
 * Returns true when running inside the Capacitor Android app shell,
 * a standalone installed PWA, or the PiaogenApp user agent.
 */
export function isAppShellEnvironment(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as AppShellWindow;
  const nav = window.navigator as StandaloneNavigator;
  return (
    win.Capacitor?.isNativePlatform?.() === true ||
    /PiaogenApp/i.test(nav.userAgent) ||
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function subscribeAppShell(callback: () => void) {
  const mediaQuery = window.matchMedia("(display-mode: standalone)");
  mediaQuery.addEventListener("change", callback);
  window.addEventListener("appinstalled", callback);
  return () => {
    mediaQuery.removeEventListener("change", callback);
    window.removeEventListener("appinstalled", callback);
  };
}

function getAppShellSnapshot(): boolean {
  return isAppShellEnvironment();
}

function getAppShellServerSnapshot(): boolean {
  return false;
}

/**
 * SSR-safe hook indicating whether the UI is running inside a mobile/app shell
 * (Capacitor native WebView or standalone PWA).
 */
export function useIsAppShell(): boolean {
  return useSyncExternalStore(
    subscribeAppShell,
    getAppShellSnapshot,
    getAppShellServerSnapshot
  );
}
