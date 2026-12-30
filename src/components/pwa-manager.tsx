"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Download, WifiOff, X } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { EASE_EDITORIAL } from "@/components/motion-primitives";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_STORAGE_KEY = "piaogen_pwa_install_dismissed";

let deferredPromptStore: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();
const dismissListeners = new Set<() => void>();

function notifyPromptListeners() {
  for (const listener of promptListeners) {
    listener();
  }
}

function setDeferredPrompt(next: BeforeInstallPromptEvent | null) {
  if (deferredPromptStore === next) return;
  deferredPromptStore = next;
  notifyPromptListeners();
}

function subscribePrompt(callback: () => void) {
  promptListeners.add(callback);
  return () => {
    promptListeners.delete(callback);
  };
}

function getPromptSnapshot() {
  return deferredPromptStore;
}

function getPromptServerSnapshot() {
  return null;
}

function dismissInstallPrompt() {
  try {
    window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
  } catch {
    // Ignore storage write failures (e.g. private browsing restrictions).
  }
  for (const listener of dismissListeners) {
    listener();
  }
}

function subscribeDismiss(callback: () => void) {
  dismissListeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    dismissListeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

function getDismissSnapshot() {
  try {
    return window.localStorage.getItem(DISMISS_STORAGE_KEY) === "1";
  } catch {
    return true;
  }
}

function getDismissServerSnapshot() {
  return true;
}

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

function getOnlineServerSnapshot() {
  return true;
}

function subscribeStandalone(callback: () => void) {
  const mediaQuery = window.matchMedia("(display-mode: standalone)");
  mediaQuery.addEventListener("change", callback);
  window.addEventListener("appinstalled", callback);
  return () => {
    mediaQuery.removeEventListener("change", callback);
    window.removeEventListener("appinstalled", callback);
  };
}

function getStandaloneSnapshot() {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function getStandaloneServerSnapshot() {
  return true;
}

function subscribeNoop() {
  return () => {};
}

function isMobileOrCapacitor(): boolean {
  const win = window as Window & {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  return (
    win.Capacitor?.isNativePlatform?.() === true ||
    /PiaogenApp|Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(
      navigator.userAgent
    )
  );
}

function getMobileOrAppSnapshot() {
  return isMobileOrCapacitor();
}

function getMobileOrAppServerSnapshot() {
  return true;
}

/**
 * Registers the service worker, surfaces a subtle offline indicator, and offers
 * an unobtrusive install prompt when supported.
 */
export function PwaManager() {
  const pathname = usePathname();
  const reduced = useReducedMotion() ?? false;
  const [installing, setInstalling] = useState(false);

  const isOnline = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getOnlineServerSnapshot
  );
  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    getStandaloneServerSnapshot
  );
  const isMobileOrApp = useSyncExternalStore(
    subscribeNoop,
    getMobileOrAppSnapshot,
    getMobileOrAppServerSnapshot
  );
  const deferredPrompt = useSyncExternalStore(
    subscribePrompt,
    getPromptSnapshot,
    getPromptServerSnapshot
  );
  const dismissed = useSyncExternalStore(
    subscribeDismiss,
    getDismissSnapshot,
    getDismissServerSnapshot
  );

  useEffect(() => {
    if (isMobileOrCapacitor()) {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => {
            for (const reg of regs) {
              reg.unregister().catch(() => {});
            }
          })
          .catch(() => {});
      }
      return;
    }

    let registration: ServiceWorkerRegistration | undefined;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => {
          registration = reg;
        })
        .catch(() => {});
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        registration?.update().catch(() => {});
      }
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } catch {
      // Ignore canceled or failed prompt calls.
    } finally {
      setDeferredPrompt(null);
      setInstalling(false);
    }
  }

  const showOfflineBanner = !isOnline && pathname !== "/offline";
  const showInstallPrompt =
    !isMobileOrApp &&
    !isStandalone &&
    !dismissed &&
    pathname !== "/login" &&
    pathname !== "/offline" &&
    deferredPrompt !== null;

  return (
    <>
      <AnimatePresence>
        {showOfflineBanner && (
          <motion.div
            key="pwa-offline-banner"
            role="status"
            aria-live="polite"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
            className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-50 flex justify-center px-4"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#3A3733] bg-[#141413]/95 px-3.5 py-1.5 text-xs font-medium text-[#FAF9F5] shadow-md backdrop-blur-md">
              <WifiOff className="size-3.5 text-brand" />
              <span>当前处于离线状态</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showInstallPrompt && (
          <motion.aside
            key="pwa-install-prompt"
            aria-label="安装应用提示"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
            className="fixed right-5 bottom-5 z-40 w-[360px] max-w-[calc(100vw-2.5rem)]"
          >
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-card/95 p-3.5 shadow-lg backdrop-blur-md">
              <BrandMark className="size-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">
                  安装「票根」
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  添加到桌面，像原生应用一样打开
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleInstallClick}
                disabled={installing}
                className="h-8 shrink-0 rounded-full px-3.5 text-xs"
              >
                <Download className="size-3.5" />
                安装
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={dismissInstallPrompt}
                aria-label="关闭安装提示"
                className="size-7 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
