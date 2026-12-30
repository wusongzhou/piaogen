"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { motion } from "motion/react";
import { ArrowRight, ReceiptText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AnimatedNumber,
  Reveal,
  fadeUpItemVariants,
  staggerContainerVariants,
} from "@/components/motion-primitives";
import { PageHeader } from "@/components/page-header";
import { cn } from "@/lib/utils";
import { BANK_SHORT_LABELS, type BankCode, type DashboardStats } from "@/lib/types";

function OverviewChartsSkeleton() {
  return (
    <div className="grid gap-x-16 gap-y-10 lg:grid-cols-12 lg:gap-y-14">
      <section className="border-t border-border pt-6 sm:pt-8 lg:col-span-7">
        <div className="mb-5 sm:mb-7">
          <Skeleton className="h-7 w-32" />
        </div>
        <Skeleton className="h-[240px] w-full rounded-xl sm:h-[300px]" />
      </section>
      <section className="border-t border-border pt-6 sm:pt-8 lg:col-span-5">
        <div className="mb-5 sm:mb-7">
          <Skeleton className="h-7 w-32" />
        </div>
        <div className="flex h-[200px] items-center justify-center">
          <Skeleton className="size-44 rounded-full" />
        </div>
        <div className="mt-6 space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-10" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

const OverviewCharts = dynamic(
  () => import("@/components/overview-charts").then((m) => m.OverviewCharts),
  {
    ssr: false,
    loading: () => <OverviewChartsSkeleton />,
  }
);

const RANGE_LABELS: Record<string, string> = {
  "7": "近 7 天",
  "30": "近 30 天",
  "90": "近 90 天",
  month: "本月至今",
  all: "全部记录",
};

const MOBILE_RANGE_PILLS = [
  { value: "month", label: "本月" },
  { value: "7", label: "近7天" },
  { value: "30", label: "近30天" },
  { value: "90", label: "近90天" },
  { value: "all", label: "全部" },
] as const;

function formatMoney(n: number | null | undefined): string {
  if (n === null || n === undefined) return "--";
  return n.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Borderless editorial section: hairline on top, serif heading, calm description. */
function Section({
  title,
  description,
  action,
  className,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Reveal className={className}>
      <section className="border-t border-border pt-5 sm:pt-8">
        <div className="mb-3.5 flex items-end justify-between gap-4 sm:mb-7">
          <div>
            <h3 className="font-serif text-lg font-medium tracking-tight text-foreground sm:text-2xl">
              {title}
            </h3>
            {description && (
              <p className="mt-1 text-xs text-muted-foreground sm:mt-1.5 sm:text-sm">
                {description}
              </p>
            )}
          </div>
          {action}
        </div>
        {children}
      </section>
    </Reveal>
  );
}

function Stat({
  label,
  caption,
  children,
}: {
  label: string;
  caption: string;
  children: ReactNode;
}) {
  return (
    <motion.div
      variants={fadeUpItemVariants}
      className="min-w-0 rounded-2xl border border-border/75 bg-card/90 p-3.5 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 lg:border-l lg:border-border lg:pl-8 lg:first:border-l-0 lg:first:pl-0"
    >
      <p className="text-xs text-muted-foreground sm:text-sm">{label}</p>
      <div className="mt-1.5 font-serif text-[clamp(18px,5.2vw,22px)] leading-tight font-medium tracking-tight whitespace-nowrap tabular-nums text-foreground sm:mt-2 sm:text-4xl">
        {children}
      </div>
      <p className="mt-1.5 truncate text-[11px] text-muted-foreground sm:mt-2 sm:text-sm">
        {caption}
      </p>
    </motion.div>
  );
}

const BANK_OPTIONS: Array<{ value: BankCode | "all"; label: string }> = [
  { value: "all", label: "全部银行" },
  { value: "cmb", label: "招行" },
  { value: "abc", label: "农行" },
];

function isCreditTx(transType: string): boolean {
  return (
    transType.includes("退") ||
    transType.includes("返现") ||
    transType.includes("冲正")
  );
}

interface OverviewTabProps {
  stats: DashboardStats | null;
  loading: boolean;
  rangeKey: string;
  onRangeChange: (val: string) => void;
  bankFilter: BankCode | "all";
  onBankChange: (val: BankCode | "all") => void;
  onJumpToTransactions: () => void;
  onStartSync: () => void;
}

export function OverviewTab({
  stats,
  loading,
  rangeKey,
  onRangeChange,
  bankFilter,
  onBankChange,
  onJumpToTransactions,
  onStartSync,
}: OverviewTabProps) {
  if (loading && !stats) {
    return (
      <div className="space-y-6 sm:space-y-20">
        <div className="space-y-3 sm:hidden">
          <div className="space-y-3 rounded-2xl border border-border/80 bg-card p-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-4 w-16 rounded-full" />
            </div>
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-3.5 w-36" />
          </div>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-7 w-14 rounded-full" />
            ))}
          </div>
        </div>

        <div className="hidden flex-col gap-6 pb-4 sm:flex sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-3xl space-y-4">
            <Skeleton className="h-4 w-16" />
            <div className="space-y-3">
              <Skeleton className="h-10 w-64 sm:h-12 sm:w-80" />
              <Skeleton className="h-10 w-48 sm:h-12 sm:w-64" />
            </div>
            <Skeleton className="h-4 w-72 sm:w-96" />
          </div>
          <Skeleton className="h-9 w-full rounded-full sm:w-[148px]" />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="space-y-2.5 rounded-2xl border border-border/75 bg-card/90 p-3.5 sm:space-y-3 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 lg:border-l lg:border-border lg:pl-8 lg:first:border-l-0 lg:first:pl-0"
            >
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-7 w-28 sm:h-10 sm:w-40" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>

        <div className="grid gap-x-16 gap-y-14 lg:grid-cols-12">
          <section className="border-t border-border pt-8 lg:col-span-7">
            <div className="mb-7">
              <Skeleton className="h-7 w-32" />
            </div>
            <Skeleton className="h-[240px] w-full rounded-xl sm:h-[300px]" />
          </section>
          <section className="border-t border-border pt-8 lg:col-span-5">
            <div className="mb-7">
              <Skeleton className="h-7 w-32" />
            </div>
            <div className="flex h-[200px] items-center justify-center">
              <Skeleton className="size-44 rounded-full" />
            </div>
            <div className="mt-6 space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-10" />
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  const kpis = stats?.kpis;
  const snapshots = stats?.bankSnapshots;
  const hasTransactions = (kpis?.txCount ?? 0) > 0;
  const rangeLabel = RANGE_LABELS[rangeKey] ?? "统计区间";
  const isAbcView = bankFilter === "abc";
  const creditLabel = isAbcView ? "农行授信额度" : "招行可用额度";
  const creditValue = isAbcView
    ? snapshots?.abc.creditLimit ?? kpis?.availableCredit ?? null
    : snapshots?.cmb.availableCredit ?? kpis?.availableCredit ?? null;
  const creditCaption = isAbcView
    ? snapshots?.abc.latestStatementDate
      ? `月结截至 ${snapshots.abc.latestStatementDate}`
      : "等待同步农行月账单"
    : snapshots?.cmb.latestStatementDate
      ? `截至 ${snapshots.cmb.latestStatementDate}`
      : "等待同步每日信用管家";

  const pointsLabel = isAbcView ? "农行可用积分" : "招行积分余额";
  const pointsValue = isAbcView
    ? snapshots?.abc.pointsBalance ?? kpis?.pointsBalance ?? null
    : snapshots?.cmb.pointsBalance ?? kpis?.pointsBalance ?? null;
  const pointsCaption = isAbcView
    ? "农业银行金穗积分"
    : bankFilter === "all" && snapshots?.abc.pointsBalance != null
      ? `农行积分 ${snapshots.abc.pointsBalance.toLocaleString("zh-CN")}`
      : stats?.cardBreakdown?.[0]
        ? `主力卡 · ${stats.cardBreakdown[0].cardLast4}`
        : "招商银行信用卡积分";

  return (
    <div className="space-y-6 sm:space-y-20">
      {/* Mobile App Hero */}
      <div className="space-y-3 sm:hidden">
        <div className="rounded-2xl border border-border/80 bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {rangeLabel}总支出
            </span>
            <Badge
              variant="secondary"
              size="sm"
              className="font-mono text-[10px] font-normal text-muted-foreground tabular-nums"
            >
              {kpis?.latestStatementDate
                ? `截至 ${kpis.latestStatementDate.slice(5)}`
                : "待同步"}
            </Badge>
          </div>
          <div className="mt-2 font-serif text-[34px] leading-none font-medium tracking-tight tabular-nums text-brand-deep">
            <AnimatedNumber
              value={kpis?.totalSpent ?? 0}
              format={(n) => `¥${formatMoney(n)}`}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums">
              已同步 {kpis?.totalSyncedEmails ?? 0} 封账单邮件
            </span>
            {!hasTransactions && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                className="h-6 rounded-full px-2.5 text-[11px]"
                onClick={onStartSync}
              >
                立即同步
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {BANK_OPTIONS.map((opt) => {
            const active = bankFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onBankChange(opt.value)}
                className={cn(
                  "shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors active:scale-95",
                  active
                    ? "bg-brand-soft text-brand-deep"
                    : "border border-border/80 bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div
          role="tablist"
          aria-label="统计周期"
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
        >
          {MOBILE_RANGE_PILLS.map((pill) => {
            const active = rangeKey === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onRangeChange(pill.value)}
                className={cn(
                  "shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors active:scale-95",
                  active
                    ? "bg-foreground text-background"
                    : "border border-border/80 bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Hero */}
      <PageHeader
        className="hidden sm:flex"
        eyebrow="消费总览"
        title={
          <>
            {rangeLabel}，共消费
            <br className="hidden sm:block" />{" "}
            <span className="text-brand-deep">
              <AnimatedNumber
                value={kpis?.totalSpent ?? 0}
                format={(n) => `¥${formatMoney(n)}`}
              />
            </span>
          </>
        }
        description={
          kpis?.latestStatementDate
            ? `最新账单快照 ${kpis.latestStatementDate}，已同步 ${kpis.totalSyncedEmails} 封账单邮件。`
            : undefined
        }
      >
        <div className="flex items-center gap-2">
          <Select
            value={bankFilter}
            onValueChange={(v) => onBankChange(v as BankCode | "all")}
          >
            <SelectTrigger className="w-fit min-w-[110px] rounded-full bg-card px-4">
              <SelectValue placeholder="银行来源" />
            </SelectTrigger>
            <SelectContent>
              {BANK_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={rangeKey} onValueChange={onRangeChange}>
            <SelectTrigger className="w-fit min-w-[132px] rounded-full bg-card px-4 sm:w-[148px]">
              <SelectValue placeholder="统计周期" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(RANGE_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </PageHeader>

      {/* Key figures: 2x2 cards on mobile, borderless columns separated by hairlines on desktop */}
      <motion.div
        variants={staggerContainerVariants}
        initial="hidden"
        animate="show"
        className="grid grid-cols-2 gap-3 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4"
      >
        <Stat
          label="交易笔数"
          caption={`活跃 ${kpis?.activeDays ?? 0} 天${
            kpis && kpis.refundAmount > 0
              ? ` · 退款/返现 ¥${formatMoney(kpis.refundAmount)}`
              : ""
          }`}
        >
          <AnimatedNumber
            value={kpis?.txCount ?? 0}
            format={(n) => `${Math.round(n)} 笔`}
          />
        </Stat>

        <Stat label={creditLabel} caption={creditCaption}>
          {creditValue !== null && creditValue !== undefined ? (
            <AnimatedNumber
              value={creditValue}
              format={(n) => `¥${formatMoney(n)}`}
            />
          ) : (
            "--"
          )}
        </Stat>

        <Stat label={pointsLabel} caption={pointsCaption}>
          {pointsValue !== null && pointsValue !== undefined ? (
            <AnimatedNumber
              value={pointsValue}
              format={(n) => Math.round(n).toLocaleString("zh-CN")}
            />
          ) : (
            "--"
          )}
        </Stat>

        <Stat
          label="日均支出"
          caption={
            stats?.categoryBreakdown?.[0]
              ? `${stats.categoryBreakdown[0].category} 占 ${stats.categoryBreakdown[0].percentage}%`
              : "按统计区间天数平均"
          }
        >
          <AnimatedNumber
            value={kpis?.dailyAvg ?? 0}
            format={(n) => `¥${formatMoney(n)}`}
          />
        </Stat>
      </motion.div>

      {!hasTransactions ? (
        <Reveal>
          <Empty className="rounded-none border-x-0 border-b-0 border-t border-border py-16 sm:py-24">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ReceiptText />
              </EmptyMedia>
              <EmptyTitle className="text-2xl sm:text-3xl">
                暂无账单消费记录
              </EmptyTitle>
              <EmptyDescription className="text-sm sm:text-base">
                暂未同步银行账单邮件，点击下方按钮立即拉取并解析账单。
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button className="rounded-full px-6" onClick={onStartSync}>
                立即同步账单
              </Button>
            </EmptyContent>
          </Empty>
        </Reveal>
      ) : (
        <div
          className={cn(
            "space-y-6 transition-opacity duration-200 sm:space-y-20",
            loading ? "opacity-70" : "opacity-100"
          )}
        >
          <OverviewCharts stats={stats} />

          <div className="grid gap-x-16 gap-y-8 sm:gap-y-14 lg:grid-cols-12">
            <Section
              title="支付渠道"
              className="lg:col-span-5"
            >
              <div className="space-y-6">
                {(stats?.channelBreakdown ?? []).map((ch) => (
                  <div key={ch.channel} className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">
                          {ch.channel}
                        </span>
                        <Badge variant="secondary" size="sm">
                          {ch.count} 笔
                        </Badge>
                      </div>
                      <span className="tabular-nums text-foreground">
                        ¥{formatMoney(ch.amount)}
                      </span>
                    </div>
                    <Progress
                      value={Math.min(100, Math.max(0, ch.percentage))}
                      className="h-1.5"
                    />
                  </div>
                ))}
              </div>
            </Section>

            <Section
              title="近期消费"
              className="lg:col-span-7"
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onJumpToTransactions}
                  className="group -mr-3 gap-1 rounded-full px-3 text-foreground hover:bg-secondary"
                >
                  查看全部
                  <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Button>
              }
            >
              <ul className="divide-y divide-border/70">
                {(stats?.recentTransactions ?? []).map((tx) => {
                  const credit = isCreditTx(tx.trans_type);
                  const isEstimated =
                    Boolean(tx.original_currency) && tx.fx_source === "estimated";
                  return (
                    <li
                      key={tx.id}
                      onClick={onJumpToTransactions}
                      className="-mx-2 flex cursor-pointer items-center justify-between gap-4 rounded-xl px-2 py-3.5 transition-colors active:bg-secondary/50 sm:mx-0 sm:cursor-default sm:rounded-none sm:px-0 sm:active:bg-transparent"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[15px] font-medium text-foreground">
                            {tx.merchant}
                          </span>
                          <Badge
                            variant="outline"
                            size="sm"
                            className="shrink-0"
                          >
                            {tx.category}
                          </Badge>
                        </div>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {BANK_SHORT_LABELS[tx.bank] ?? "招行"} ·{" "}
                          {tx.trans_date}
                          {tx.trans_time ? ` ${tx.trans_time}` : ""} ·{" "}
                          {tx.channel ?? "直接消费"}
                          {tx.card_last4 ? ` · 尾号${tx.card_last4}` : ""}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <div
                          className={cn(
                            "font-serif text-lg tabular-nums",
                            credit ? "text-sage" : "text-foreground"
                          )}
                        >
                          {credit ? "+" : "-"}
                          {isEstimated ? "≈ " : ""}¥
                          {formatMoney(Math.abs(tx.amount))}
                        </div>
                        {tx.original_currency && tx.original_amount != null && (
                          <div className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            {tx.original_currency} {tx.original_amount.toFixed(2)}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}
