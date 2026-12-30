"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ListOrdered,
  LogOut,
  PawPrint,
  RefreshCw,
  Settings,
  Sparkles,
  Timer,
  Trash2,
  AlertTriangle,
  X,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { BrandMark } from "@/components/brand-mark";
import { BeianLinks } from "@/components/beian-links";
import { RouteCurtainReveal } from "@/components/login-curtains";
import { EASE_EDITORIAL, SPRING_PILL } from "@/components/motion-primitives";
import { OverviewTab } from "@/components/overview-tab";
import { useIsAppShell } from "@/lib/app-mode";
import { useBillChat } from "@/lib/use-bill-chat";
import {
  formatTimerClock,
  useElapsedSeconds,
} from "@/lib/use-capsule-ticker";
import { cn } from "@/lib/utils";
import type {
  BankCode,
  DashboardStats,
  EnvReadiness,
  FlashCapsuleSummary,
  PetDewormingSummary,
} from "@/lib/types";

function TabSkeleton() {
  return (
    <div className="space-y-8">
      <div className="space-y-3 pb-4">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-10 w-64 sm:h-12 sm:w-80" />
        <Skeleton className="h-4 w-72 sm:w-96" />
      </div>
      <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <Skeleton className="h-9 w-full rounded-xl" />
        <div className="space-y-3 pt-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

const TransactionsTab = dynamic(
  () => import("@/components/transactions-tab").then((m) => m.TransactionsTab),
  { loading: () => <TabSkeleton /> }
);

const SettingsTab = dynamic(
  () => import("@/components/settings-tab").then((m) => m.SettingsTab),
  { loading: () => <TabSkeleton /> }
);

function AiTabSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between">
      <div className="space-y-3 p-4 sm:p-6">
        <div className="flex items-center gap-2.5 pb-2">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="h-6 w-28" />
        </div>
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-2xl" />
        ))}
      </div>
      <div className="border-t border-border/80 px-3 py-2.5 sm:px-4 sm:py-3">
        <Skeleton className="h-10 w-full rounded-full" />
      </div>
    </div>
  );
}

const AiChatPanel = dynamic(
  () => import("@/components/ai-chat-panel").then((m) => m.AiChatPanel),
  { ssr: false, loading: () => <AiTabSkeleton /> }
);

const AiChatSheet = dynamic(
  () => import("@/components/ai-chat-sheet").then((m) => m.AiChatSheet),
  { ssr: false }
);

const PetDewormingSheet = dynamic(
  () =>
    import("@/components/pet-deworming-sheet").then(
      (m) => m.PetDewormingSheet
    ),
  { ssr: false }
);

const FlashCapsuleSheet = dynamic(
  () =>
    import("@/components/flash-capsule-sheet").then(
      (m) => m.FlashCapsuleSheet
    ),
  { ssr: false }
);

function getCurrentMonthRange(): { startDate: string; endDate: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return {
    startDate: `${y}-${m}-01`,
    endDate: `${y}-${m}-${d}`,
  };
}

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

const NAV_ITEMS = [
  { key: "overview", label: "总览", shortLabel: "总览", Icon: LayoutDashboard },
  { key: "transactions", label: "消费明细", shortLabel: "明细", Icon: ListOrdered },
  { key: "settings", label: "设置", shortLabel: "设置", Icon: Settings },
] as const;

const MOBILE_NAV_ITEMS = [
  { key: "overview", shortLabel: "总览", Icon: LayoutDashboard },
  { key: "transactions", shortLabel: "明细", Icon: ListOrdered },
  { key: "ai", shortLabel: "AI 助手", Icon: Sparkles },
  { key: "settings", shortLabel: "设置", Icon: Settings },
] as const;

interface DashboardShellProps {
  initialStats?: DashboardStats | null;
  initialEnv?: EnvReadiness | null;
  initialPetSummary?: PetDewormingSummary | null;
  initialCapsuleSummary?: FlashCapsuleSummary | null;
}

export function DashboardShell({
  initialStats = null,
  initialEnv = null,
  initialPetSummary = null,
  initialCapsuleSummary = null,
}: DashboardShellProps) {
  const router = useRouter();
  const isAppShell = useIsAppShell();
  const [activeTab, setActiveTab] = useState("overview");
  const [rangeKey, setRangeKey] = useState("30");
  const [bankFilter, setBankFilter] = useState<BankCode | "all">("all");
  const [stats, setStats] = useState<DashboardStats | null>(initialStats);
  const [env, setEnv] = useState<EnvReadiness | null>(initialEnv);
  const [petSummary, setPetSummary] = useState<PetDewormingSummary | null>(
    initialPetSummary
  );
  const [capsuleSummary, setCapsuleSummary] =
    useState<FlashCapsuleSummary | null>(initialCapsuleSummary);
  const [loading, setLoading] = useState(!initialStats);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [syncTriggerKey, setSyncTriggerKey] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMounted, setChatMounted] = useState(false);
  const [petOpen, setPetOpen] = useState(false);
  const [petMounted, setPetMounted] = useState(false);
  const [capsuleOpen, setCapsuleOpen] = useState(false);
  const [capsuleMounted, setCapsuleMounted] = useState(false);
  const [petBannerDismissed, setPetBannerDismissed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const hasInitialDataRef = useRef(Boolean(initialStats));
  const handlingPopstateRef = useRef(false);
  const activeTabRef = useRef(activeTab);
  const chatOpenRef = useRef(chatOpen);
  const petOpenRef = useRef(petOpen);
  const capsuleOpenRef = useRef(capsuleOpen);
  const capsuleElapsedSec = useElapsedSeconds(
    capsuleSummary?.active?.started_at ?? null
  );

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (rangeKey === "month") {
        const r = getCurrentMonthRange();
        sp.set("startDate", r.startDate);
        sp.set("endDate", r.endDate);
      } else if (rangeKey !== "all") {
        sp.set("days", rangeKey);
      }
      if (bankFilter !== "all") {
        sp.set("bank", bankFilter);
      }
      const res = await fetch(`/api/dashboard?${sp.toString()}`);
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setStats(data.stats ?? null);
      setEnv(data.env ?? null);
    } finally {
      setLoading(false);
    }
  }, [rangeKey, bankFilter, router]);

  useEffect(() => {
    if (hasInitialDataRef.current) {
      hasInitialDataRef.current = false;
      return;
    }
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchDashboard();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchDashboard, refreshSignal]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    activeTabRef.current = activeTab;
    chatOpenRef.current = chatOpen;
    petOpenRef.current = petOpen;
    capsuleOpenRef.current = capsuleOpen;
  }, [activeTab, chatOpen, petOpen, capsuleOpen]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      handlingPopstateRef.current = true;
      try {
        const st = (event.state ?? {}) as {
          piaogenOverlay?: string;
          piaogenTab?: string;
        };
        const hadOpenOverlay =
          chatOpenRef.current || petOpenRef.current || capsuleOpenRef.current;
        if (chatOpenRef.current && st.piaogenOverlay !== "chat") {
          setChatOpen(false);
        }
        if (petOpenRef.current && st.piaogenOverlay !== "pet") {
          setPetOpen(false);
        }
        if (capsuleOpenRef.current && st.piaogenOverlay !== "capsule") {
          setCapsuleOpen(false);
        }
        if (!hadOpenOverlay) {
          const nextTab =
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
      if (capsuleOpenRef.current) {
        capsuleOpenRef.current = false;
        setCapsuleOpen(false);
        if (st.piaogenOverlay === "capsule") {
          window.history.back();
        }
        return true;
      }
      if (petOpenRef.current) {
        petOpenRef.current = false;
        setPetOpen(false);
        if (st.piaogenOverlay === "pet") {
          window.history.back();
        }
        return true;
      }
      if (chatOpenRef.current) {
        chatOpenRef.current = false;
        setChatOpen(false);
        if (st.piaogenOverlay === "chat") {
          window.history.back();
        }
        return true;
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

  const handleDataMutated = useCallback(() => {
    setRefreshSignal((s) => s + 1);
  }, []);

  const chat = useBillChat({ onChatCompleted: handleDataMutated });

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function openChatSheet() {
    setChatMounted(true);
    if (!chatOpen) {
      setChatOpen(true);
      if (
        typeof window !== "undefined" &&
        getHistoryStateObject().piaogenOverlay !== "chat"
      ) {
        window.history.pushState(
          { ...getHistoryStateObject(), piaogenOverlay: "chat" },
          ""
        );
      }
    }
  }

  function handleChatOpenChange(nextOpen: boolean) {
    setChatOpen(nextOpen);
    if (
      !nextOpen &&
      !handlingPopstateRef.current &&
      typeof window !== "undefined" &&
      window.history.state?.piaogenOverlay === "chat"
    ) {
      window.history.back();
    }
  }

  function openPetSheet() {
    setPetMounted(true);
    if (!petOpen) {
      setPetOpen(true);
      if (
        typeof window !== "undefined" &&
        getHistoryStateObject().piaogenOverlay !== "pet"
      ) {
        window.history.pushState(
          { ...getHistoryStateObject(), piaogenOverlay: "pet" },
          ""
        );
      }
    }
  }

  function handlePetOpenChange(nextOpen: boolean) {
    setPetOpen(nextOpen);
    if (
      !nextOpen &&
      !handlingPopstateRef.current &&
      typeof window !== "undefined" &&
      window.history.state?.piaogenOverlay === "pet"
    ) {
      window.history.back();
    }
  }

  function openCapsuleSheet() {
    setCapsuleMounted(true);
    if (!capsuleOpen) {
      setCapsuleOpen(true);
      if (
        typeof window !== "undefined" &&
        getHistoryStateObject().piaogenOverlay !== "capsule"
      ) {
        window.history.pushState(
          { ...getHistoryStateObject(), piaogenOverlay: "capsule" },
          ""
        );
      }
    }
  }

  function handleCapsuleOpenChange(nextOpen: boolean) {
    setCapsuleOpen(nextOpen);
    if (
      !nextOpen &&
      !handlingPopstateRef.current &&
      typeof window !== "undefined" &&
      window.history.state?.piaogenOverlay === "capsule"
    ) {
      window.history.back();
    }
  }

  function handleTabChange(nextTab: string) {
    if (nextTab === activeTab) {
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
  }

  function handleQuickSync() {
    handleTabChange("settings");
    setSyncTriggerKey((k) => k + 1);
  }

  const missingEnvConfig =
    env !== null &&
    (!env.qqEmailConfigured ||
      !env.qqAuthCodeConfigured ||
      !env.codebuddyKeyConfigured);

  const isAiTab = activeTab === "ai";

  const mobileTitle =
    activeTab === "transactions"
      ? "消费明细"
      : activeTab === "ai"
        ? "AI 助手"
        : activeTab === "settings"
          ? "设置"
          : "票根";

  return (
    <div
      className={cn(
        "flex min-h-screen flex-col bg-background",
        isAiTab && "max-sm:h-[100dvh] max-sm:min-h-0 max-sm:overflow-hidden"
      )}
    >
      <RouteCurtainReveal />
      {/* Header: borderless until the page scrolls, like anthropic.com */}
      <header
        className={cn(
          "sticky top-0 z-30 shrink-0 bg-background/85 pt-safe backdrop-blur-md transition-[border-color] duration-300 select-none",
          scrolled
            ? "border-b border-border/80"
            : isAiTab
              ? "border-b border-border/80 sm:border-transparent"
              : "border-b border-transparent"
        )}
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3.5 sm:h-16 sm:gap-4 sm:px-6">
          <Link
            href="/"
            className="hidden shrink-0 items-center gap-2.5 sm:flex"
            aria-label="票根"
          >
            <BrandMark className="size-7" />
            <span className="font-serif text-[22px] font-medium tracking-tight text-foreground">
              票根
            </span>
          </Link>

          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex min-w-0 shrink cursor-pointer items-center gap-2 text-left sm:hidden"
            aria-label="回到顶部"
          >
            {activeTab === "overview" && <BrandMark className="size-6 shrink-0" />}
            {isAiTab && <Sparkles className="size-4 shrink-0 text-brand-deep" />}
            <span className="truncate font-serif text-[19px] font-medium tracking-tight text-foreground">
              {mobileTitle}
            </span>
          </button>

          <LayoutGroup id="header-nav">
            <nav
              aria-label="主导航"
              className="hidden h-full items-stretch gap-6 sm:flex"
            >
              {NAV_ITEMS.map(({ key, label }) => {
                const active = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleTabChange(key)}
                    className={`relative cursor-pointer text-[15px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset ${
                      active
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                    {active && (
                      <motion.span
                        layoutId="header-nav-underline"
                        transition={SPRING_PILL}
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-foreground"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </LayoutGroup>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {isAiTab && chat.messages.length > 0 && !chat.loading && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={chat.clearChat}
                className="h-8 gap-1 rounded-full px-2 text-xs text-muted-foreground hover:text-foreground sm:hidden"
              >
                <Trash2 className="size-3.5" />
                清空
              </Button>
            )}
            {activeTab === "overview" && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 rounded-full sm:hidden"
                onClick={() => void fetchDashboard()}
                disabled={loading}
                aria-label="刷新看板"
              >
                <RefreshCw
                  className={cn(
                    "size-4 text-muted-foreground",
                    loading && "animate-spin text-brand-deep"
                  )}
                />
              </Button>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "relative h-8 rounded-full px-2.5 text-xs sm:h-9 sm:px-3.5 sm:text-sm",
                    petSummary?.urgent &&
                      "border-brand/50 bg-brand-soft/45 text-brand-deep hover:bg-brand-soft/70"
                  )}
                  onClick={openPetSheet}
                  aria-label="妞妞驱虫记录"
                >
                  <PawPrint
                    className={cn(
                      "size-3.5",
                      petSummary?.urgent ? "text-brand-deep" : "text-muted-foreground"
                    )}
                  />
                  <span>妞妞</span>
                  {petSummary?.urgent && (
                    <Badge
                      size="sm"
                      className="h-4 bg-brand px-1.5 text-[10px] leading-none text-white tabular-nums"
                    >
                      {petSummary.urgent.daysRemaining < 0
                        ? "超期"
                        : petSummary.urgent.daysRemaining === 0
                          ? "今天"
                          : `${petSummary.urgent.daysRemaining}天`}
                    </Badge>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>妞妞驱虫记录</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "relative h-8 rounded-full px-2.5 text-xs sm:h-9 sm:px-3.5 sm:text-sm",
                    capsuleSummary?.active &&
                      "border-brand/50 bg-brand-soft/45 text-brand-deep hover:bg-brand-soft/70"
                  )}
                  onClick={openCapsuleSheet}
                  aria-label="闪灵胶囊"
                >
                  {capsuleSummary?.active ? (
                    <>
                      <span className="size-2 shrink-0 animate-pulse rounded-full bg-brand" />
                      <span className="hidden max-w-[88px] truncate sm:inline">
                        {capsuleSummary.active.title}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums sm:text-xs">
                        {formatTimerClock(capsuleElapsedSec)}
                      </span>
                    </>
                  ) : (
                    <>
                      <Timer className="size-3.5 text-muted-foreground" />
                      <span>胶囊</span>
                    </>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {capsuleSummary?.active
                  ? `进行中：${capsuleSummary.active.title}`
                  : "闪灵胶囊"}
              </TooltipContent>
            </Tooltip>
            <Button
              variant="outline"
              size="sm"
              className="hidden h-9 rounded-full px-3.5 sm:inline-flex"
              onClick={openChatSheet}
            >
              <Sparkles className="size-3.5 text-brand-deep" />
              <span>AI 账单助手</span>
            </Button>
            {env?.accessPasswordEnabled && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="hidden size-9 rounded-full sm:inline-flex"
                    onClick={handleLogout}
                    aria-label="退出登录"
                  >
                    <LogOut className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>退出登录</TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
        {loading && stats && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-brand-soft/60">
            <div className="animate-top-bar h-full w-1/3 rounded-full bg-brand" />
          </div>
        )}
      </header>

      <main
        className={cn(
          "mx-auto w-full max-w-6xl flex-1",
          isAiTab
            ? "flex min-h-0 flex-col overflow-hidden p-0 sm:block sm:space-y-10 sm:px-6 sm:pt-14 sm:pb-24"
            : "space-y-5 px-4 pt-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:space-y-10 sm:px-6 sm:pt-14 sm:pb-24"
        )}
      >
        <AnimatePresence initial={false}>
          {missingEnvConfig && (
            <motion.div
              key="missing-env-alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
              className={isAiTab ? "hidden sm:block" : undefined}
            >
              <Alert className="border-[#E3C9BA] bg-[#FAF1EB] text-[#3D2419]">
                <AlertTriangle className="size-4 text-brand-deep" />
                <AlertTitle className="font-medium">
                  尚有环境变量未配置，真实邮件同步暂不可用
                </AlertTitle>
                <AlertDescription className="flex w-full flex-col items-start justify-between gap-2.5 text-[#5D3F30] sm:flex-row sm:items-center sm:gap-3">
                  <span className="text-xs sm:text-sm">
                    检测到未完整配置{" "}
                    {!env?.qqEmailConfigured && (
                      <code className="rounded bg-[#EFE1D8] px-1.5 py-0.5 font-mono text-[11px] text-[#3D2419]">
                        QQ_EMAIL
                      </code>
                    )}{" "}
                    {!env?.qqAuthCodeConfigured && (
                      <code className="rounded bg-[#EFE1D8] px-1.5 py-0.5 font-mono text-[11px] text-[#3D2419]">
                        QQ_IMAP_AUTH_CODE
                      </code>
                    )}{" "}
                    {!env?.codebuddyKeyConfigured && (
                      <code className="rounded bg-[#EFE1D8] px-1.5 py-0.5 font-mono text-[11px] text-[#3D2419]">
                        CODEBUDDY_API_KEY
                      </code>
                    )}
                    。请补全环境变量后重启服务。
                  </span>
                </AlertDescription>
              </Alert>
            </motion.div>
          )}

          {petSummary?.urgent && !petBannerDismissed && (
            <motion.div
              key="pet-deworming-alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
              className={isAiTab ? "hidden sm:block" : undefined}
            >
              <Alert className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[#E3C9BA] bg-[#FAF1EB] px-4 py-3 text-[#3D2419]">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand-deep">
                    <PawPrint className="size-3.5" />
                  </span>
                  <span className="text-xs sm:text-sm">
                    妞妞的<strong>{petSummary.urgent.label}</strong>
                    {petSummary.urgent.daysRemaining < 0
                      ? `已超期 ${Math.abs(petSummary.urgent.daysRemaining)} 天（原定 ${petSummary.urgent.nextDueDate}）`
                      : petSummary.urgent.daysRemaining === 0
                        ? `就是今天（${petSummary.urgent.nextDueDate}）`
                        : `还有 ${petSummary.urgent.daysRemaining} 天到期（${petSummary.urgent.nextDueDate}）`}
                    。
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    className="rounded-full px-3"
                    onClick={openPetSheet}
                  >
                    去打卡
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="忽略本次提醒"
                    onClick={() => setPetBannerDismissed(true)}
                    className="rounded-full text-[#7D5844] hover:bg-[#EFE1D8] hover:text-[#3D2419]"
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              </Alert>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
            className={
              isAiTab
                ? "flex min-h-0 flex-1 flex-col sm:mx-auto sm:h-[calc(100dvh-11rem)] sm:max-w-3xl sm:overflow-hidden sm:rounded-2xl sm:border sm:border-border sm:bg-card"
                : undefined
            }
          >
            {activeTab === "overview" && (
              <OverviewTab
                stats={stats}
                loading={loading}
                rangeKey={rangeKey}
                onRangeChange={setRangeKey}
                bankFilter={bankFilter}
                onBankChange={setBankFilter}
                onJumpToTransactions={() => handleTabChange("transactions")}
                onStartSync={handleQuickSync}
              />
            )}

            {activeTab === "transactions" && (
              <TransactionsTab
                refreshSignal={refreshSignal}
                onDataMutated={handleDataMutated}
              />
            )}

            {isAiTab && (
              <AiChatPanel
                chat={chat}
                codebuddyReady={Boolean(env?.codebuddyKeyConfigured)}
                variant="page"
              />
            )}

            {activeTab === "settings" && (
              <SettingsTab
                env={env}
                refreshSignal={refreshSignal}
                autoTriggerKey={syncTriggerKey}
                onDataMutated={handleDataMutated}
                onLogout={env?.accessPasswordEnabled ? handleLogout : undefined}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Editorial footer (desktop web only; hidden on mobile and app shell) */}
      {!isAppShell && (
        <footer className="hidden border-t border-border/70 sm:block">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-10 sm:flex-row sm:px-6">
            <div className="flex items-center gap-2.5">
              <BrandMark className="size-6" />
              <span className="font-serif text-lg text-foreground">票根</span>
            </div>
            <BeianLinks className="justify-center sm:justify-end" />
          </div>
        </footer>
      )}

      {/* Mobile Bottom Tab Bar */}
      <LayoutGroup id="mobile-nav">
        <nav
          aria-label="移动端主导航"
          className={cn(
            "z-40 border-t border-border/80 bg-background/95 pb-safe backdrop-blur-md select-none sm:hidden",
            isAiTab ? "static shrink-0" : "fixed inset-x-0 bottom-0"
          )}
        >
          <div className="grid grid-cols-4">
            {MOBILE_NAV_ITEMS.map(({ key, shortLabel, Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleTabChange(key)}
                  className={cn(
                    "relative flex min-h-[54px] cursor-pointer flex-col items-center justify-center gap-1 py-1.5 text-[11px] transition-transform duration-150 active:scale-95 focus:outline-none focus-visible:bg-secondary/50",
                    active
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span className="relative flex h-7 w-12 items-center justify-center rounded-full">
                    {active && (
                      <motion.span
                        layoutId="mobile-nav-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-full bg-brand-soft/85"
                      />
                    )}
                    <Icon
                      className={cn(
                        "relative z-10 size-[18px]",
                        active && "text-brand-deep"
                      )}
                    />
                  </span>
                  <span className="leading-none">{shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </LayoutGroup>

      {chatMounted && (
        <AiChatSheet
          open={chatOpen}
          onOpenChange={handleChatOpenChange}
          codebuddyReady={Boolean(env?.codebuddyKeyConfigured)}
          chat={chat}
        />
      )}

      {petMounted && (
        <PetDewormingSheet
          open={petOpen}
          onOpenChange={handlePetOpenChange}
          initialSummary={petSummary}
          onSummaryChange={setPetSummary}
        />
      )}

      {capsuleMounted && (
        <FlashCapsuleSheet
          open={capsuleOpen}
          onOpenChange={handleCapsuleOpenChange}
          initialSummary={capsuleSummary}
          onSummaryChange={setCapsuleSummary}
        />
      )}
    </div>
  );
}
