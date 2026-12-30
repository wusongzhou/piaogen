"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  LayoutDashboard,
  ListOrdered,
  PawPrint,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BrandMark } from "@/components/brand-mark";
import { BeianLinks } from "@/components/beian-links";
import { DashboardHeader } from "@/components/dashboard-header";
import { RouteCurtainReveal } from "@/components/login-curtains";
import { EASE_EDITORIAL, SPRING_PILL } from "@/components/motion-primitives";
import { OverviewTab } from "@/components/overview-tab";
import { useIsAppShell } from "@/lib/app-mode";
import { nowChinaDate } from "@/lib/time";
import { useBillChat } from "@/lib/use-bill-chat";
import {
  useShellNavigation,
  type ShellOverlay,
  type ShellTab,
} from "@/lib/use-shell-navigation";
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

const loadTransactionsTab = () =>
  import("@/components/transactions-tab").then((m) => m.TransactionsTab);
const loadSettingsTab = () =>
  import("@/components/settings-tab").then((m) => m.SettingsTab);
const loadAiChatPanel = () =>
  import("@/components/ai-chat-panel").then((m) => m.AiChatPanel);
const loadAiChatSheet = () =>
  import("@/components/ai-chat-sheet").then((m) => m.AiChatSheet);
const loadPetDewormingSheet = () =>
  import("@/components/pet-deworming-sheet").then((m) => m.PetDewormingSheet);
const loadFlashCapsuleSheet = () =>
  import("@/components/flash-capsule-sheet").then((m) => m.FlashCapsuleSheet);

const TransactionsTab = dynamic(loadTransactionsTab, {
  loading: () => <TabSkeleton />,
});

const SettingsTab = dynamic(loadSettingsTab, {
  loading: () => <TabSkeleton />,
});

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

const AiChatPanel = dynamic(loadAiChatPanel, {
  ssr: false,
  loading: () => <AiTabSkeleton />,
});

const AiChatSheet = dynamic(loadAiChatSheet, { ssr: false });

const PetDewormingSheet = dynamic(loadPetDewormingSheet, { ssr: false });

const FlashCapsuleSheet = dynamic(loadFlashCapsuleSheet, { ssr: false });

function prefetchTabChunk(tab: ShellTab): void {
  if (tab === "transactions") {
    void loadTransactionsTab();
  } else if (tab === "settings") {
    void loadSettingsTab();
  } else if (tab === "ai") {
    void loadAiChatPanel();
  }
}

function prefetchOverlayChunk(overlay: ShellOverlay): void {
  if (overlay === "capsule") {
    void loadFlashCapsuleSheet();
  } else if (overlay === "pet") {
    void loadPetDewormingSheet();
  } else if (overlay === "chat") {
    void loadAiChatSheet();
  }
}

function getCurrentMonthRange(): { startDate: string; endDate: string } {
  const today = nowChinaDate();
  return {
    startDate: `${today.slice(0, 7)}-01`,
    endDate: today,
  };
}

const MOBILE_NAV_ITEMS: ReadonlyArray<{
  key: ShellTab;
  shortLabel: string;
  Icon: typeof LayoutDashboard;
}> = [
  { key: "overview", shortLabel: "总览", Icon: LayoutDashboard },
  { key: "transactions", shortLabel: "明细", Icon: ListOrdered },
  { key: "ai", shortLabel: "AI 助手", Icon: Sparkles },
  { key: "settings", shortLabel: "设置", Icon: Settings },
];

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
  const {
    activeTab,
    handleTabChange,
    chatOpen,
    chatMounted,
    petOpen,
    petMounted,
    capsuleOpen,
    capsuleMounted,
    openOverlay,
    handleOverlayOpenChange,
  } = useShellNavigation();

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
  const [petBannerDismissed, setPetBannerDismissed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [visitedTabs, setVisitedTabs] = useState<Record<ShellTab, boolean>>({
    overview: true,
    transactions: false,
    ai: false,
    settings: false,
  });
  const hasInitialDataRef = useRef(Boolean(initialStats));
  const dashboardAbortRef = useRef<AbortController | null>(null);

  const handleSelectTab = useCallback(
    (nextTab: ShellTab) => {
      setVisitedTabs((prev) =>
        prev[nextTab] ? prev : { ...prev, [nextTab]: true }
      );
      handleTabChange(nextTab);
    },
    [handleTabChange]
  );

  useEffect(() => {
    const warm = () => {
      void loadTransactionsTab();
      void loadFlashCapsuleSheet();
      void loadPetDewormingSheet();
      void loadAiChatSheet();
      void loadSettingsTab();
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(warm, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  const fetchDashboard = useCallback(async () => {
    dashboardAbortRef.current?.abort();
    const controller = new AbortController();
    dashboardAbortRef.current = controller;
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
      const res = await fetch(`/api/dashboard?${sp.toString()}`, {
        signal: controller.signal,
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (dashboardAbortRef.current !== controller) return;
      setStats(data.stats ?? null);
      setEnv(data.env ?? null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
    } finally {
      if (dashboardAbortRef.current === controller) {
        setLoading(false);
      }
    }
  }, [rangeKey, bankFilter, router]);

  useEffect(() => {
    return () => {
      dashboardAbortRef.current?.abort();
    };
  }, []);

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

  const handleDataMutated = useCallback(() => {
    setRefreshSignal((s) => s + 1);
  }, []);

  const chat = useBillChat({ onChatCompleted: handleDataMutated });

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function handleQuickSync() {
    handleSelectTab("settings");
    setSyncTriggerKey((k) => k + 1);
  }

  const missingEnvConfig =
    env !== null &&
    (!env.qqEmailConfigured ||
      !env.qqAuthCodeConfigured ||
      !env.codebuddyKeyConfigured);

  const isAiTab = activeTab === "ai";

  return (
    <div
      className={cn(
        "flex min-h-screen flex-col bg-background",
        isAiTab && "max-sm:h-[100dvh] max-sm:min-h-0 max-sm:overflow-hidden"
      )}
    >
      <RouteCurtainReveal />

      <DashboardHeader
        activeTab={activeTab}
        onTabChange={handleSelectTab}
        onPrefetchTab={prefetchTabChunk}
        onPrefetchOverlay={prefetchOverlayChunk}
        scrolled={scrolled}
        loading={loading}
        hasStats={Boolean(stats)}
        env={env}
        petSummary={petSummary}
        capsuleSummary={capsuleSummary}
        canClearChat={chat.messages.length > 0 && !chat.loading}
        onClearChat={chat.clearChat}
        onRefreshDashboard={() => void fetchDashboard()}
        onOpenPet={() => openOverlay("pet")}
        onOpenCapsule={() => openOverlay("capsule")}
        onOpenChat={() => openOverlay("chat")}
        onLogout={handleLogout}
      />

      <main
        className={cn(
          "mx-auto w-full max-w-6xl flex-1",
          isAiTab
            ? "flex min-h-0 flex-col overflow-hidden p-0 sm:block sm:space-y-10 sm:px-6 sm:pt-14 sm:pb-24"
            : "min-h-[60vh] space-y-5 px-4 pt-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:space-y-10 sm:px-6 sm:pt-14 sm:pb-24"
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
                    onClick={() => openOverlay("pet")}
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

        <div className={activeTab === "overview" ? "block" : "hidden"}>
          <OverviewTab
            stats={stats}
            loading={loading}
            rangeKey={rangeKey}
            onRangeChange={setRangeKey}
            bankFilter={bankFilter}
            onBankChange={setBankFilter}
            onJumpToTransactions={() => handleSelectTab("transactions")}
            onStartSync={handleQuickSync}
          />
        </div>

        {(visitedTabs.transactions || activeTab === "transactions") && (
          <div className={activeTab === "transactions" ? "block" : "hidden"}>
            <TransactionsTab
              refreshSignal={refreshSignal}
              onDataMutated={handleDataMutated}
            />
          </div>
        )}

        {(visitedTabs.ai || isAiTab) && (
          <div
            className={
              isAiTab
                ? "flex min-h-0 flex-1 flex-col sm:mx-auto sm:h-[calc(100dvh-11rem)] sm:max-w-3xl sm:overflow-hidden sm:rounded-2xl sm:border sm:border-border sm:bg-card"
                : "hidden"
            }
          >
            <AiChatPanel
              chat={chat}
              codebuddyReady={Boolean(env?.codebuddyKeyConfigured)}
              variant="page"
            />
          </div>
        )}

        {(visitedTabs.settings || activeTab === "settings") && (
          <div className={activeTab === "settings" ? "block" : "hidden"}>
            <SettingsTab
              env={env}
              refreshSignal={refreshSignal}
              autoTriggerKey={syncTriggerKey}
              onDataMutated={handleDataMutated}
              onLogout={env?.accessPasswordEnabled ? handleLogout : undefined}
            />
          </div>
        )}
      </main>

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
                  onMouseEnter={() => prefetchTabChunk(key)}
                  onTouchStart={() => prefetchTabChunk(key)}
                  onClick={() => handleSelectTab(key)}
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
          onOpenChange={(next) => handleOverlayOpenChange("chat", next)}
          codebuddyReady={Boolean(env?.codebuddyKeyConfigured)}
          chat={chat}
        />
      )}

      {petMounted && (
        <PetDewormingSheet
          open={petOpen}
          onOpenChange={(next) => handleOverlayOpenChange("pet", next)}
          initialSummary={petSummary}
          onSummaryChange={setPetSummary}
        />
      )}

      {capsuleMounted && (
        <FlashCapsuleSheet
          open={capsuleOpen}
          onOpenChange={(next) => handleOverlayOpenChange("capsule", next)}
          initialSummary={capsuleSummary}
          onSummaryChange={setCapsuleSummary}
        />
      )}
    </div>
  );
}
