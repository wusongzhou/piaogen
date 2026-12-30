"use client";

import Link from "next/link";
import {
  LogOut,
  PawPrint,
  RefreshCw,
  Sparkles,
  Timer,
  Trash2,
} from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import { BrandMark } from "@/components/brand-mark";
import { SPRING_PILL } from "@/components/motion-primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  formatTimerClock,
  useElapsedSeconds,
} from "@/lib/use-capsule-ticker";
import type { ShellOverlay, ShellTab } from "@/lib/use-shell-navigation";
import { cn } from "@/lib/utils";
import type {
  EnvReadiness,
  FlashCapsuleSummary,
  PetDewormingSummary,
} from "@/lib/types";

const NAV_ITEMS: ReadonlyArray<{ key: ShellTab; label: string }> = [
  { key: "overview", label: "总览" },
  { key: "transactions", label: "消费明细" },
  { key: "settings", label: "设置" },
];

function CapsuleNavClock({ startedAt }: { startedAt: string }) {
  const elapsedSec = useElapsedSeconds(startedAt);
  return (
    <span className="font-mono text-[11px] tabular-nums sm:text-xs">
      {formatTimerClock(elapsedSec)}
    </span>
  );
}

interface DashboardHeaderProps {
  activeTab: ShellTab;
  onTabChange: (tab: ShellTab) => void;
  onPrefetchTab?: (tab: ShellTab) => void;
  onPrefetchOverlay?: (overlay: ShellOverlay) => void;
  scrolled: boolean;
  loading: boolean;
  hasStats: boolean;
  env: EnvReadiness | null;
  petSummary: PetDewormingSummary | null;
  capsuleSummary: FlashCapsuleSummary | null;
  canClearChat: boolean;
  onClearChat: () => void;
  onRefreshDashboard: () => void;
  onOpenPet: () => void;
  onOpenCapsule: () => void;
  onOpenChat: () => void;
  onLogout: () => void;
}

export function DashboardHeader({
  activeTab,
  onTabChange,
  onPrefetchTab,
  onPrefetchOverlay,
  scrolled,
  loading,
  hasStats,
  env,
  petSummary,
  capsuleSummary,
  canClearChat,
  onClearChat,
  onRefreshDashboard,
  onOpenPet,
  onOpenCapsule,
  onOpenChat,
  onLogout,
}: DashboardHeaderProps) {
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
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3.5 sm:h-16 sm:gap-3 sm:px-6 lg:gap-4">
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
            className="hidden h-full shrink-0 items-stretch gap-4 sm:flex lg:gap-6"
          >
            {NAV_ITEMS.map(({ key, label }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onMouseEnter={() => onPrefetchTab?.(key)}
                  onFocus={() => onPrefetchTab?.(key)}
                  onClick={() => onTabChange(key)}
                  className={`relative cursor-pointer whitespace-nowrap text-[15px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset ${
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

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 lg:gap-2">
          {isAiTab && canClearChat && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onClearChat}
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
              onClick={onRefreshDashboard}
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
                  "relative h-8 rounded-full px-2.5 text-xs sm:h-9 sm:px-3 sm:text-sm lg:px-3.5",
                  petSummary?.urgent &&
                    "border-brand/50 bg-brand-soft/45 text-brand-deep hover:bg-brand-soft/70"
                )}
                onMouseEnter={() => onPrefetchOverlay?.("pet")}
                onFocus={() => onPrefetchOverlay?.("pet")}
                onClick={onOpenPet}
                aria-label="妞妞驱虫记录"
              >
                <PawPrint
                  className={cn(
                    "size-3.5",
                    petSummary?.urgent
                      ? "text-brand-deep"
                      : "text-muted-foreground"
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
                  "relative h-8 rounded-full px-2.5 text-xs sm:h-9 sm:px-3 sm:text-sm lg:px-3.5",
                  capsuleSummary?.active &&
                    "border-brand/50 bg-brand-soft/45 text-brand-deep hover:bg-brand-soft/70"
                )}
                onMouseEnter={() => onPrefetchOverlay?.("capsule")}
                onFocus={() => onPrefetchOverlay?.("capsule")}
                onClick={onOpenCapsule}
                aria-label="闪灵胶囊"
              >
                {capsuleSummary?.active ? (
                  <>
                    <span className="size-2 shrink-0 animate-pulse rounded-full bg-brand" />
                    <span className="hidden max-w-[88px] truncate lg:inline">
                      {capsuleSummary.active.title}
                    </span>
                    <CapsuleNavClock startedAt={capsuleSummary.active.started_at} />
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
            className="hidden h-9 rounded-full px-3 sm:inline-flex lg:px-3.5"
            onMouseEnter={() => onPrefetchOverlay?.("chat")}
            onFocus={() => onPrefetchOverlay?.("chat")}
            onClick={onOpenChat}
          >
            <Sparkles className="size-3.5 text-brand-deep" />
            <span>
              AI <span className="hidden md:inline">账单</span>助手
            </span>
          </Button>
          {env?.accessPasswordEnabled && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden size-9 rounded-full sm:inline-flex"
                  onClick={onLogout}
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
      {loading && hasStats && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-brand-soft/60">
          <div className="animate-top-bar h-full w-1/3 rounded-full bg-brand" />
        </div>
      )}
    </header>
  );
}
