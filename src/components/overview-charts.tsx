"use client";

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
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Reveal } from "@/components/motion-primitives";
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

function formatMoney(n: number | null | undefined): string {
  if (n === null || n === undefined) return "--";
  return n.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function OverviewCharts({ stats }: { stats: DashboardStats | null }) {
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
    <div className="grid gap-x-16 gap-y-6 lg:grid-cols-12 lg:gap-y-14">
      <Reveal className="lg:col-span-7">
        <section className="border-t border-border pt-5 sm:pt-8">
          <div className="mb-3.5 flex items-end justify-between gap-4 sm:mb-7">
            <h3 className="font-serif text-lg font-medium tracking-tight text-foreground sm:text-2xl">
              每日消费走势
            </h3>
          </div>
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
        </section>
      </Reveal>

      <Reveal className="lg:col-span-5">
        <section className="border-t border-border pt-5 sm:pt-8">
          <div className="mb-3.5 flex items-end justify-between gap-4 sm:mb-7">
            <h3 className="font-serif text-lg font-medium tracking-tight text-foreground sm:text-2xl">
              消费类目分布
            </h3>
          </div>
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
                      backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                    }}
                  />
                  <span className="truncate text-foreground">{c.category}</span>
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {c.percentage}%
                </span>
              </li>
            ))}
          </ul>
        </section>
      </Reveal>
    </div>
  );
}
