"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ShellTab = "overview" | "transactions" | "ai" | "settings";
export type ShellOverlay = "chat" | "pet" | "capsule";

function getHistoryStateObject(): Record<string, unknown> {
  if (typeof window === "undefined") return {};
  const st = window.history.state;
  return st && typeof st === "object" ? (st as Record<string, unknown>) : {};
}

declare global {
  interface Window {
    __piaogenHandleBack?: () => boolean;
  }
}

export interface UseShellNavigationResult {
  activeTab: ShellTab;
  handleTabChange: (nextTab: ShellTab) => void;
  chatOpen: boolean;
  chatMounted: boolean;
  petOpen: boolean;
  petMounted: boolean;
  capsuleOpen: boolean;
  capsuleMounted: boolean;
  openOverlay: (overlay: ShellOverlay) => void;
  handleOverlayOpenChange: (overlay: ShellOverlay, nextOpen: boolean) => void;
}

/**
 * Coordinates shell tab state, lazy-mounted sheet overlays, browser history
 * (`pushState`/`popstate`), and the Android WebView back-gesture hook.
 */
export function useShellNavigation(): UseShellNavigationResult {
  const [activeTab, setActiveTab] = useState<ShellTab>("overview");
  const [openState, setOpenState] = useState<Record<ShellOverlay, boolean>>({
    chat: false,
    pet: false,
    capsule: false,
  });
  const [mountedState, setMountedState] = useState<
    Record<ShellOverlay, boolean>
  >({
    chat: false,
    pet: false,
    capsule: false,
  });

  const handlingPopstateRef = useRef(false);
  const activeTabRef = useRef<ShellTab>(activeTab);
  const openStateRef = useRef(openState);

  useEffect(() => {
    activeTabRef.current = activeTab;
    openStateRef.current = openState;
  }, [activeTab, openState]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      handlingPopstateRef.current = true;
      try {
        const st = (event.state ?? {}) as {
          piaogenOverlay?: string;
          piaogenTab?: string;
        };
        const currentOpen = openStateRef.current;
        const hadOpenOverlay =
          currentOpen.chat || currentOpen.pet || currentOpen.capsule;

        if (hadOpenOverlay) {
          setOpenState((prev) => {
            const next = {
              chat: prev.chat && st.piaogenOverlay === "chat",
              pet: prev.pet && st.piaogenOverlay === "pet",
              capsule: prev.capsule && st.piaogenOverlay === "capsule",
            };
            if (
              next.chat === prev.chat &&
              next.pet === prev.pet &&
              next.capsule === prev.capsule
            ) {
              return prev;
            }
            return next;
          });
        } else {
          const nextTab: ShellTab =
            st.piaogenTab === "transactions" ||
            st.piaogenTab === "settings" ||
            st.piaogenTab === "ai"
              ? st.piaogenTab
              : "overview";
          if (nextTab !== activeTabRef.current) {
            setActiveTab(nextTab);
            window.scrollTo({ top: 0, behavior: "instant" });
          }
        }
      } finally {
        queueMicrotask(() => {
          handlingPopstateRef.current = false;
        });
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const handleBack = (): boolean => {
      // Priority 1: topmost Radix modal / dialog / popover / select / dropdown
      const openFloating = document.querySelector(
        '[data-slot="alert-dialog-content"][data-state="open"],' +
          '[data-slot="dialog-content"][data-state="open"],' +
          '[data-slot="popover-content"][data-state="open"],' +
          '[data-slot="select-content"][data-state="open"],' +
          '[data-slot="dropdown-menu-content"][data-state="open"]'
      );
      if (openFloating) {
        const target = document.activeElement ?? document;
        target.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            code: "Escape",
            bubbles: true,
            cancelable: true,
          })
        );
        return true;
      }

      // Priority 2: open Sheet drawers (most recently opened overlays)
      const st = getHistoryStateObject();
      const overlayPriority: ShellOverlay[] = ["capsule", "pet", "chat"];
      for (const overlay of overlayPriority) {
        if (openStateRef.current[overlay]) {
          openStateRef.current = { ...openStateRef.current, [overlay]: false };
          setOpenState((prev) => ({ ...prev, [overlay]: false }));
          if (st.piaogenOverlay === overlay) {
            window.history.back();
          }
          return true;
        }
      }

      // Priority 3: non-home Tab
      if (activeTabRef.current !== "overview") {
        activeTabRef.current = "overview";
        setActiveTab("overview");
        window.scrollTo({ top: 0, behavior: "instant" });
        if (st.piaogenTab) {
          window.history.back();
        }
        return true;
      }

      // Root state: let native shell fall back to WebView history or double-back exit
      return false;
    };

    window.__piaogenHandleBack = handleBack;
    return () => {
      if (window.__piaogenHandleBack === handleBack) {
        delete window.__piaogenHandleBack;
      }
    };
  }, []);

  const openOverlay = useCallback((overlay: ShellOverlay) => {
    setMountedState((prev) => (prev[overlay] ? prev : { ...prev, [overlay]: true }));
    setOpenState((prev) => (prev[overlay] ? prev : { ...prev, [overlay]: true }));
    if (
      typeof window !== "undefined" &&
      getHistoryStateObject().piaogenOverlay !== overlay
    ) {
      window.history.pushState(
        { ...getHistoryStateObject(), piaogenOverlay: overlay },
        ""
      );
    }
  }, []);

  const handleOverlayOpenChange = useCallback(
    (overlay: ShellOverlay, nextOpen: boolean) => {
      setOpenState((prev) =>
        prev[overlay] === nextOpen ? prev : { ...prev, [overlay]: nextOpen }
      );
      if (
        !nextOpen &&
        !handlingPopstateRef.current &&
        typeof window !== "undefined" &&
        window.history.state?.piaogenOverlay === overlay
      ) {
        window.history.back();
      }
    },
    []
  );

  const handleTabChange = useCallback((nextTab: ShellTab) => {
    if (nextTab === activeTabRef.current) {
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
      if (!handlingPopstateRef.current) {
        if (nextTab === "overview") {
          if (getHistoryStateObject().piaogenTab) {
            window.history.back();
          }
        } else if (getHistoryStateObject().piaogenTab) {
          window.history.replaceState(
            { ...getHistoryStateObject(), piaogenTab: nextTab },
            ""
          );
        } else {
          window.history.pushState(
            { ...getHistoryStateObject(), piaogenTab: nextTab },
            ""
          );
        }
      }
    }
  }, []);

  return {
    activeTab,
    handleTabChange,
    chatOpen: openState.chat,
    chatMounted: mountedState.chat,
    petOpen: openState.pet,
    petMounted: mountedState.pet,
    capsuleOpen: openState.capsule,
    capsuleMounted: mountedState.capsule,
    openOverlay,
    handleOverlayOpenChange,
  };
}
