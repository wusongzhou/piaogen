"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, ReceiptText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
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
import type { DashboardStats } from "@/lib/types";

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
  "var(--chart-9)",
  "var(--chart-10)",
];

const dailyChartConfig = {
  amount: {
    label: "当日消费",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

const RANGE_LABELS: Record<string, string> = {
  "7": "近 7 天",
  "30": "近 30 天",
  "90": "近 90 天",
  month: "本月至今",
  all: "全部记录",
};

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
      <section className="border-t border-border pt-6 sm:pt-8">
        <div className="mb-5 flex items-end justify-between gap-4 sm:mb-7">
          <div>
            <h3 className="font-serif text-2xl font-medium tracking-tight text-foreground">
              {title}
            </h3>
            {description && (
              <p className="mt-1.5 text-sm text-muted-foreground">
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
      className="min-w-0 lg:border-l lg:border-border lg:pl-8 lg:first:border-l-0 lg:first:pl-0"
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-2 font-serif text-[28px] leading-tight font-medium tracking-tight tabular-nums text-foreground sm:text-4xl">
        {children}
      </div>
      <p className="mt-2 truncate text-xs text-muted-foreground sm:text-sm">
        {caption}
      </p>
    </motion.div>
  );
}

interface OverviewTabProps {
  stats: DashboardStats | null;
  loading: boolean;
  rangeKey: string;
  onRangeChange: (val: string) => void;
  onJumpToTransactions: () => void;
  onStartSync: () => void;
}

export function OverviewTab({
  stats,
  loading,
  rangeKey,
  onRangeChange,
  onJumpToTransactions,
  onStartSync,
}: OverviewTabProps) {
  if (loading && !stats) {
    return (
      <div className="space-y-14 sm:space-y-20">
        <div className="flex flex-col gap-6 pb-4 sm:flex-row sm:items-end sm:justify-between">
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

        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="space-y-3 lg:border-l lg:border-border lg:pl-8 lg:first:border-l-0 lg:first:pl-0"
            >
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-9 w-32 sm:h-10 sm:w-40" />
              <Skeleton className="h-3.5 w-28" />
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
  const hasTransactions = (kpis?.txCount ?? 0) > 0;
  const rangeLabel = RANGE_LABELS[rangeKey] ?? "统计区间";
  const categoryChartConfig: ChartConfig = Object.fromEntries(
    (stats?.categoryBreakdown ?? []).map((entry, idx) => [
      entry.category,
      {
        label: entry.category,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      },
    ])
  );

  return (
    <div className="space-y-10 sm:space-y-20">
      {/* Hero */}
      <PageHeader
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
            ? `最新账单快照 ${kpis.latestStatementDate}，已同步 ${kpis.totalSyncedEmails} 封日报邮件。`
            : undefined
        }
      >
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
      </PageHeader>

      {/* Key figures: borderless columns separated by hairlines */}
      <motion.div
        variants={staggerContainerVariants}
        initial="hidden"
        animate="show"
        className="grid grid-cols-2 gap-x-5 gap-y-6 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4"
      >
        <Stat
          label="交易笔数"
          caption={`活跃 ${kpis?.activeDays ?? 0} 天${
            kpis && kpis.refundAmount > 0
              ? ` · 退款 ¥${formatMoney(kpis.refundAmount)}`
              : ""
          }`}
        >
          <AnimatedNumber
            value={kpis?.txCount ?? 0}
            format={(n) => `${Math.round(n)} 笔`}
          />
        </Stat>

        <Stat
          label="招行可用额度"
          caption={
            kpis?.latestStatementDate
              ? `截至 ${kpis.latestStatementDate}`
              : "等待同步每日信用管家"
          }
        >
          {kpis?.availableCredit !== null &&
          kpis?.availableCredit !== undefined ? (
            <AnimatedNumber
              value={kpis.availableCredit}
              format={(n) => `¥${formatMoney(n)}`}
            />
          ) : (
            "--"
          )}
        </Stat>

        <Stat
          label="招行积分余额"
          caption={
            stats?.cardBreakdown?.[0]
              ? `主力卡 · ${stats.cardBreakdown[0].cardLast4}`
              : "招商银行信用卡积分"
          }
        >
          {kpis?.pointsBalance !== null && kpis?.pointsBalance !== undefined ? (
            <AnimatedNumber
              value={kpis.pointsBalance}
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
                暂未同步招商银行《每日信用管家》邮件，点击下方按钮立即拉取并解析账单。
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
            "space-y-10 transition-opacity duration-200 sm:space-y-20",
            loading ? "opacity-70" : "opacity-100"
          )}
        >
          <div className="grid gap-x-16 gap-y-10 lg:grid-cols-12 lg:gap-y-14">
            <Section
              title="每日消费走势"
              className="lg:col-span-7"
            >
              <ChartContainer
                config={dailyChartConfig}
                className="aspect-auto h-[240px] w-full min-w-0 sm:h-[300px]"
              >
                <BarChart
                  data={stats?.dailySeries ?? []}
                  margin={{ top: 12, right: 14, left: -4, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#EAE7DF"
                  />
                  <XAxis
                    dataKey="date"
                    interval="preserveStartEnd"
                    minTickGap={22}
                    padding={{ left: 6, right: 10 }}
                    tickMargin={6}
                    tickFormatter={(v: string) => v.slice(5)}
                    tick={{ fontSize: 11, fill: "#78756E" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    width={44}
                    tick={{ fontSize: 11, fill: "#78756E" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => `¥${v}`}
                  />
                  <ChartTooltip
                    cursor={{ fill: "rgba(217, 119, 87, 0.08)" }}
                    content={
                      <ChartTooltipContent
                        labelFormatter={(label) => `日期：${label}`}
                        formatter={(value, _name, item) => (
                          <div className="flex flex-1 items-center justify-between gap-4">
                            <span className="flex items-center gap-1.5 text-muted-foreground">
                              <span
                                className="size-2.5 shrink-0 rounded-[2px]"
                                style={{
                                  backgroundColor:
                                    item.color ?? "var(--color-amount)",
                                }}
                              />
                              当日消费
                            </span>
                            <span className="font-mono font-medium text-foreground tabular-nums">
                              ¥{formatMoney(Number(value ?? 0))}
                            </span>
                          </div>
                        )}
                      />
                    }
                  />
                  <Bar
                    dataKey="amount"
                    fill="var(--color-amount)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                    isAnimationActive={true}
                    animationDuration={550}
                    animationEasing="ease-out"
                  />
                </BarChart>
              </ChartContainer>
            </Section>

            <Section
              title="消费类目分布"
              className="lg:col-span-5"
            >
              <ChartContainer
                config={categoryChartConfig}
                className="mx-auto aspect-auto h-[200px] w-full min-w-0"
              >
                <PieChart>
                  <Pie
                    data={stats?.categoryBreakdown ?? []}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={2}
                    stroke="#FAF9F5"
                    strokeWidth={2}
                    isAnimationActive={true}
                    animationDuration={600}
                    animationEasing="ease-out"
                  >
                    {(stats?.categoryBreakdown ?? []).map((entry, idx) => (
                      <Cell
                        key={entry.category}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        hideLabel
                        nameKey="category"
                        formatter={(value, name, item) => (
                          <div className="flex flex-1 items-center justify-between gap-4">
                            <span className="flex items-center gap-1.5 text-muted-foreground">
                              <span
                                className="size-2.5 shrink-0 rounded-[2px]"
                                style={{
                                  backgroundColor:
                                    (item.payload as { fill?: string } | undefined)
                                      ?.fill ?? item.color,
                                }}
                              />
                              {String(name)}
                            </span>
                            <span className="font-mono font-medium text-foreground tabular-nums">
                              ¥{formatMoney(Number(value ?? 0))}
                            </span>
                          </div>
                        )}
                      />
                    }
                  />
                </PieChart>
              </ChartContainer>
              <ul className="mt-6 divide-y divide-border/70 text-sm">
                {(stats?.categoryBreakdown ?? []).slice(0, 6).map((c, idx) => (
                  <li
                    key={c.category}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            CHART_COLORS[idx % CHART_COLORS.length],
                        }}
                      />
                      <span className="truncate text-foreground">
                        {c.category}
                      </span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {c.percentage}%
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          <div className="grid gap-x-16 gap-y-14 lg:grid-cols-12">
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
                {(stats?.recentTransactions ?? []).map((tx) => (
                  <li
                    key={tx.id}
                    className="flex items-center justify-between gap-4 py-3.5"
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
                        {tx.trans_date} {tx.trans_time ?? ""} ·{" "}
                        {tx.channel ?? "直接消费"}
                        {tx.card_last4 ? ` · 尾号${tx.card_last4}` : ""}
                      </p>
                    </div>
                    <div
                      className={cn(
                        "shrink-0 text-right font-serif text-lg tabular-nums",
                        tx.trans_type.includes("退")
                          ? "text-sage"
                          : "text-foreground"
                      )}
                    >
                      {tx.trans_type.includes("退") ? "+" : "-"}¥
                      {formatMoney(Math.abs(tx.amount))}
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}
