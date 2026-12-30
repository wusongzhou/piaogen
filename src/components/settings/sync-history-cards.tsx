"use client";

import { Clock, Mail } from "lucide-react";
import {
  HISTORY_PAGE_SIZE,
  TablePager,
} from "@/components/settings/table-pager";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatTokens, formatUsd } from "@/lib/billing";
import { formatChinaDateTime } from "@/lib/time";
import {
  BANK_SHORT_LABELS,
  type BankCode,
  type SyncRunRecord,
  type SyncedEmailRecord,
} from "@/lib/types";

interface SyncHistoryCardsProps {
  loadingHistory: boolean;
  syncedEmails: SyncedEmailRecord[];
  emailsPage: number;
  emailsTotal: number;
  emailsBank: BankCode | "all";
  loadingEmailsPage: boolean;
  onFetchEmailsPage: (
    nextPage: number,
    nextBank?: BankCode | "all"
  ) => Promise<void>;
  syncRuns: SyncRunRecord[];
  runsPage: number;
  runsTotal: number;
  loadingRunsPage: boolean;
  onFetchRunsPage: (nextPage: number) => Promise<void>;
}

const EMAIL_BANK_TABS = [
  { value: "all", label: "全部" },
  { value: "cmb", label: "招行" },
  { value: "abc", label: "农行" },
] as const;

function getRunStatusMeta(status: string): {
  label: string;
  className: string;
  variant: "secondary" | "outline";
} {
  if (status === "success") {
    return {
      label: "成功",
      className:
        "text-[10px] border-[#D2DFCA] bg-sage-soft text-sage hover:bg-sage-soft",
      variant: "outline",
    };
  }
  if (status === "error") {
    return {
      label: "失败",
      className:
        "text-[10px] border-destructive/25 bg-destructive/10 text-destructive hover:bg-destructive/10",
      variant: "outline",
    };
  }
  return {
    label: "运行中",
    className: "text-[10px]",
    variant: "secondary",
  };
}

export function SyncHistoryCards({
  loadingHistory,
  syncedEmails,
  emailsPage,
  emailsTotal,
  emailsBank,
  loadingEmailsPage,
  onFetchEmailsPage,
  syncRuns,
  runsPage,
  runsTotal,
  loadingRunsPage,
  onFetchRunsPage,
}: SyncHistoryCardsProps) {
  return (
    <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="font-serif text-lg font-medium">
            已同步账单邮件
          </CardTitle>
          <div className="flex items-center gap-1">
            {EMAIL_BANK_TABS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={loadingEmailsPage}
                onClick={() => void onFetchEmailsPage(1, opt.value)}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  emailsBank === opt.value
                    ? "bg-foreground text-background"
                    : "border border-border/80 bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {/* Mobile list */}
          <div
            className={`divide-y divide-border/70 rounded-xl border border-border bg-card transition-opacity md:hidden ${
              loadingEmailsPage ? "opacity-60" : ""
            }`}
          >
            {loadingHistory && syncedEmails.length === 0 ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 p-3"
                >
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-20" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                  <div className="space-y-1.5 text-right">
                    <Skeleton className="ml-auto h-3.5 w-10" />
                    <Skeleton className="ml-auto h-3 w-16" />
                  </div>
                </div>
              ))
            ) : syncedEmails.length === 0 ? (
              <Empty className="border-0 py-6">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Mail />
                  </EmptyMedia>
                  <EmptyTitle className="text-sm">暂无已同步邮件</EmptyTitle>
                </EmptyHeader>
              </Empty>
            ) : (
              syncedEmails.map((mail) => (
                <div
                  key={mail.uid}
                  className="flex items-center justify-between gap-2 p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-1.5 font-medium">
                      <span>
                        {mail.statement_date ??
                          mail.email_date?.slice(0, 10) ??
                          "--"}
                      </span>
                      <Badge
                        variant="outline"
                        size="sm"
                        className="text-[10px]"
                      >
                        {BANK_SHORT_LABELS[mail.bank] ?? "招行"} ·{" "}
                        {mail.statement_type === "monthly" ? "月" : "日"}
                      </Badge>
                    </div>
                    {mail.email_date && (
                      <div className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        邮件{" "}
                        {formatChinaDateTime(mail.email_date, {
                          includeYear: false,
                        }) || mail.email_date.slice(0, 10)}
                      </div>
                    )}
                    <div className="mt-0.5 text-muted-foreground">
                      {mail.bank === "abc" ? "授信额度：" : "可用额度："}
                      {mail.available_credit !== null
                        ? `¥${mail.available_credit.toLocaleString("zh-CN", {
                            minimumFractionDigits: 2,
                          })}`
                        : "--"}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-medium">{mail.tx_count} 笔</div>
                    <div className="text-muted-foreground">
                      积分 {mail.points_balance ?? "--"}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop table */}
          <div
            className={`hidden overflow-hidden rounded-xl border border-border bg-card transition-opacity md:block ${
              loadingEmailsPage ? "opacity-60" : ""
            }`}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>账单日期</TableHead>
                  <TableHead>可用 / 授信额度</TableHead>
                  <TableHead>积分</TableHead>
                  <TableHead className="text-right">明细数</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingHistory && syncedEmails.length === 0 ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <TableRow key={idx}>
                      <TableCell>
                        <Skeleton className="h-3.5 w-20" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-3.5 w-24" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-3.5 w-14" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-3.5 w-10" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : syncedEmails.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="p-2">
                      <Empty className="border-0 py-6">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <Mail />
                          </EmptyMedia>
                          <EmptyTitle className="text-sm">
                            暂无已同步邮件
                          </EmptyTitle>
                        </EmptyHeader>
                      </Empty>
                    </TableCell>
                  </TableRow>
                ) : (
                  syncedEmails.map((mail) => (
                    <TableRow key={mail.uid}>
                      <TableCell className="text-xs font-medium">
                        <div className="flex items-center gap-1.5">
                          <span>
                            {mail.statement_date ??
                              mail.email_date?.slice(0, 10) ??
                              "--"}
                          </span>
                          <Badge
                            variant="outline"
                            size="sm"
                            className="text-[10px]"
                          >
                            {BANK_SHORT_LABELS[mail.bank] ?? "招行"} ·{" "}
                            {mail.statement_type === "monthly" ? "月" : "日"}
                          </Badge>
                        </div>
                        {mail.email_date && (
                          <div className="text-[11px] font-normal text-muted-foreground tabular-nums">
                            邮件{" "}
                            {formatChinaDateTime(mail.email_date, {
                              includeYear: false,
                            }) || mail.email_date.slice(0, 10)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {mail.available_credit !== null
                          ? `¥${mail.available_credit.toLocaleString("zh-CN", {
                              minimumFractionDigits: 2,
                            })}`
                          : "--"}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {mail.points_balance ?? "--"}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {mail.tx_count} 笔
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <TablePager
            page={emailsPage}
            pageSize={HISTORY_PAGE_SIZE}
            total={emailsTotal}
            loading={loadingEmailsPage}
            onPageChange={(p) => void onFetchEmailsPage(p)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-lg font-medium">
            同步任务执行记录
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* Mobile list */}
          <div
            className={`divide-y divide-border/70 rounded-xl border border-border bg-card transition-opacity md:hidden ${
              loadingRunsPage ? "opacity-60" : ""
            }`}
          >
            {loadingHistory && syncRuns.length === 0 ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 p-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <Skeleton className="h-4 w-14 rounded-full" />
                      <Skeleton className="h-4 w-10 rounded-full" />
                    </div>
                    <Skeleton className="h-3 w-28" />
                  </div>
                  <Skeleton className="h-3.5 w-16" />
                </div>
              ))
            ) : syncRuns.length === 0 ? (
              <Empty className="border-0 py-6">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Clock />
                  </EmptyMedia>
                  <EmptyTitle className="text-sm">
                    暂无同步任务执行记录
                  </EmptyTitle>
                </EmptyHeader>
              </Empty>
            ) : (
              syncRuns.map((run) => {
                const runTokens =
                  (run.input_tokens ?? 0) + (run.output_tokens ?? 0);
                const statusMeta = getRunStatusMeta(run.status);
                return (
                  <div
                    key={run.id}
                    className="flex items-center justify-between gap-2 p-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant="outline"
                          size="sm"
                          className="text-[10px]"
                        >
                          {run.trigger_type === "cron" ? "定时" : "手动"}
                        </Badge>
                        <Badge
                          size="sm"
                          className={statusMeta.className}
                          variant={statusMeta.variant}
                        >
                          {statusMeta.label}
                        </Badge>
                        {run.model && (
                          <span className="truncate font-mono text-[10px] text-muted-foreground">
                            {run.model}
                          </span>
                        )}
                      </div>
                      <div className="text-muted-foreground tabular-nums">
                        {run.started_at}
                      </div>
                    </div>
                    <div className="text-right text-muted-foreground tabular-nums">
                      <div>
                        {run.emails_synced} 封 / {run.transactions_saved} 笔
                      </div>
                      {runTokens > 0 && (
                        <div className="font-mono text-[10px]">
                          {formatTokens(runTokens)} tok
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop table */}
          <div
            className={`hidden overflow-hidden rounded-xl border border-border bg-card transition-opacity md:block ${
              loadingRunsPage ? "opacity-60" : ""
            }`}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>状态</TableHead>
                  <TableHead>模型</TableHead>
                  <TableHead>结果 / Token</TableHead>
                  <TableHead className="text-right">开始时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingHistory && syncRuns.length === 0 ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <TableRow key={idx}>
                      <TableCell>
                        <Skeleton className="h-5 w-20 rounded-full" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-3.5 w-24" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-3.5 w-20" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-3.5 w-24" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : syncRuns.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="p-2">
                      <Empty className="border-0 py-6">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <Clock />
                          </EmptyMedia>
                          <EmptyTitle className="text-sm">
                            暂无同步任务执行记录
                          </EmptyTitle>
                        </EmptyHeader>
                      </Empty>
                    </TableCell>
                  </TableRow>
                ) : (
                  syncRuns.map((run) => {
                    const runTokens =
                      (run.input_tokens ?? 0) + (run.output_tokens ?? 0);
                    const statusMeta = getRunStatusMeta(run.status);
                    return (
                      <TableRow key={run.id}>
                        <TableCell className="text-xs">
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant="outline"
                              size="sm"
                              className="text-[10px]"
                            >
                              {run.trigger_type === "cron" ? "定时" : "手动"}
                            </Badge>
                            <Badge
                              size="sm"
                              className={statusMeta.className}
                              variant={statusMeta.variant}
                            >
                              {statusMeta.label}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[120px] truncate font-mono text-[11px] text-muted-foreground">
                          {run.model || "--"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground tabular-nums">
                          <div>
                            {run.emails_synced} 封 / {run.transactions_saved} 笔
                          </div>
                          {runTokens > 0 && (
                            <div className="font-mono text-[10px]">
                              {formatTokens(runTokens)} tok
                              {run.cost_usd > 0
                                ? ` · ${formatUsd(run.cost_usd)}`
                                : ""}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                          {run.started_at.slice(5)}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <TablePager
            page={runsPage}
            pageSize={HISTORY_PAGE_SIZE}
            total={runsTotal}
            loading={loadingRunsPage}
            onPageChange={(p) => void onFetchRunsPage(p)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
