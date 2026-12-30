"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  Mail,
  Play,
  RefreshCw,
  Terminal,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { EASE_EDITORIAL } from "@/components/motion-primitives";
import { SyncHistoryCards } from "@/components/settings/sync-history-cards";
import { EditorialSection } from "@/components/shared/editorial-section";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { formatTokens, formatUsd } from "@/lib/billing";
import { consumeSseStream } from "@/lib/sse-client";
import { formatChinaDateTime, nowChinaTime } from "@/lib/time";
import type {
  BankCode,
  EnvReadiness,
  SyncRunRecord,
  SyncStreamEvent,
  SyncedEmailRecord,
} from "@/lib/types";

interface LogLine {
  id: number;
  kind: "status" | "tool" | "assistant" | "done" | "error";
  text: string;
  time: string;
}

const BASE_SYNC_DAY_OPTIONS = [1, 3, 7, 30, 90, 365] as const;

interface SyncSectionProps {
  env: EnvReadiness | null;
  effectiveSyncModel: string;
  defaultSyncDays: string;
  autoTriggerKey: number;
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
  onSyncCompleted: () => Promise<void>;
  onDataMutated: () => void;
}

export function SyncSection({
  env,
  effectiveSyncModel,
  defaultSyncDays,
  autoTriggerKey,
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
  onSyncCompleted,
  onDataMutated,
}: SyncSectionProps) {
  const [days, setDays] = useState(defaultSyncDays || "30");
  const [includeSynced, setIncludeSynced] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [mobileLogsOpen, setMobileLogsOpen] = useState(false);
  const [testingImap, setTestingImap] = useState(false);
  const [imapTestResult, setImapTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const logSeq = useRef(1);
  const lastAutoKey = useRef(autoTriggerKey);
  const daysDirtyRef = useRef(false);
  const prevDefaultDaysRef = useRef(defaultSyncDays);

  useEffect(() => {
    if (defaultSyncDays === prevDefaultDaysRef.current) return;
    prevDefaultDaysRef.current = defaultSyncDays;
    if (!daysDirtyRef.current && defaultSyncDays) {
      queueMicrotask(() => setDays(String(defaultSyncDays)));
    }
  }, [defaultSyncDays]);

  const appendLog = useCallback((kind: LogLine["kind"], text: string) => {
    const time = nowChinaTime();
    setLogs((prev) => [...prev, { id: logSeq.current++, kind, text, time }]);
  }, []);

  const handleStartSync = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    setLogs([]);
    appendLog(
      "status",
      `发起同步任务（回溯 ${days} 天，重新同步已读=${includeSynced ? "是" : "否"}）...`
    );

    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          days: Number(days) || 30,
          limit: 30,
          includeSynced,
        }),
      });

      if (!res.ok) {
        if (res.status === 401) {
          appendLog("error", "登录状态已失效，请重新登录");
          toast.error("登录状态已失效，请重新登录");
          return;
        }
        let errMsg = `同步请求失败（HTTP ${res.status}）`;
        try {
          const errBody = (await res.json()) as { error?: string };
          if (errBody?.error) errMsg = errBody.error;
        } catch {
          // ignore non-json error response
        }
        appendLog("error", errMsg);
        toast.error(errMsg);
        return;
      }

      await consumeSseStream<SyncStreamEvent>(res, (evt) => {
        if (evt.type === "status") {
          appendLog("status", evt.message);
        } else if (evt.type === "tool_use") {
          appendLog(
            "tool",
            `调用 MCP 工具：${evt.tool} ${evt.input ? JSON.stringify(evt.input).slice(0, 120) : ""}`
          );
        } else if (evt.type === "assistant") {
          appendLog("assistant", evt.text);
        } else if (evt.type === "done") {
          const usageStr = evt.usage
            ? ` · 模型 ${evt.usage.model ?? "默认"} · Token ${formatTokens(
                evt.usage.inputTokens
              )} in / ${formatTokens(evt.usage.outputTokens)} out${
                evt.usage.costUsd > 0
                  ? ` (${formatUsd(evt.usage.costUsd)})`
                  : ""
              }`
            : "";
          appendLog(
            "done",
            `同步完成！共处理 ${evt.emailsSynced} 封邮件，提取 ${evt.transactionsSaved} 笔交易${usageStr}`
          );
          toast.success(
            `同步完成：处理 ${evt.emailsSynced} 封邮件，提取 ${evt.transactionsSaved} 笔交易`
          );
          onDataMutated();
        } else if (evt.type === "error") {
          appendLog("error", evt.message);
          toast.error(evt.message);
        }
      });
    } catch (err) {
      appendLog(
        "error",
        err instanceof Error ? err.message : "同步请求发生网络错误"
      );
    } finally {
      setSyncing(false);
      await onSyncCompleted();
    }
  }, [syncing, days, includeSynced, appendLog, onSyncCompleted, onDataMutated]);

  useEffect(() => {
    if (autoTriggerKey !== lastAutoKey.current) {
      lastAutoKey.current = autoTriggerKey;
      Promise.resolve().then(() => {
        void handleStartSync();
      });
    }
  }, [autoTriggerKey, handleStartSync]);

  async function handleTestImap() {
    setTestingImap(true);
    setImapTestResult(null);
    try {
      const res = await fetch("/api/imap/test", { method: "POST" });
      const data = await res.json();
      if (data.ok) {
        const sourceSummary = Array.isArray(data.sources)
          ? (
              data.sources as Array<{
                label: string;
                enabled: boolean;
                matchingCount: number;
              }>
            )
              .filter((s) => s.enabled)
              .map((s) => `${s.label} ${s.matchingCount} 封`)
              .join(" · ")
          : "";
        setImapTestResult({
          ok: true,
          message: `连接成功（${data.emailMasked ?? "QQ邮箱"}），收件箱共 ${data.totalInbox} 封${
            sourceSummary
              ? `，匹配：${sourceSummary}`
              : `，匹配账单 ${data.matchingCount} 封`
          }${
            data.latestDate
              ? `，最新一封于 ${formatChinaDateTime(data.latestDate) || data.latestDate.slice(0, 10)}`
              : ""
          }。`,
        });
        toast.success("QQ 邮箱 IMAP 连接正常");
      } else {
        const errMsg = data.error || "连接测试失败";
        setImapTestResult({ ok: false, message: errMsg });
        toast.error(errMsg);
      }
    } catch {
      setImapTestResult({
        ok: false,
        message: "测试请求失败，请检查服务端状态",
      });
      toast.error("测试请求失败，请检查服务端状态");
    } finally {
      setTestingImap(false);
    }
  }

  const syncDayOptions = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...BASE_SYNC_DAY_OPTIONS,
            Number(defaultSyncDays),
            Number(days),
          ].filter((n) => Number.isInteger(n) && n >= 1 && n <= 365)
        )
      ).sort((a, b) => a - b),
    [defaultSyncDays, days]
  );

  const showMobileLogsBody = syncing || logs.length > 0 || mobileLogsOpen;

  return (
    <EditorialSection id="sync-section" title="账单同步与连接" responsiveHeader>
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
                  <span className="flex size-7 items-center justify-center rounded-full bg-secondary text-foreground/80">
                    <Mail className="size-3.5" />
                  </span>
                  QQ 邮箱 IMAP 连接器
                </CardTitle>
                {env?.qqEmailConfigured && env?.qqAuthCodeConfigured ? (
                  <Badge className="border-[#D2DFCA] bg-sage-soft text-sage hover:bg-sage-soft">
                    已配置
                  </Badge>
                ) : (
                  <Badge variant="secondary">待配置</Badge>
                )}
              </div>
              <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {env?.qqEmailMasked ? (
                  <>
                    <span>当前账号：{env.qqEmailMasked}</span>
                    <span className="text-muted-foreground/75">
                      imap.qq.com:993
                    </span>
                  </>
                ) : (
                  <span>
                    请在环境变量中配置 QQ_EMAIL 与 QQ_IMAP_AUTH_CODE
                  </span>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                variant="outline"
                size="sm"
                className="w-full rounded-full sm:w-auto"
                onClick={() => void handleTestImap()}
                disabled={testingImap}
              >
                {testingImap ? (
                  <>
                    <Spinner className="size-4" />
                    正在测试 IMAP 连通性...
                  </>
                ) : (
                  <>
                    <RefreshCw className="size-4" />
                    测试邮箱连接（不消耗 Token）
                  </>
                )}
              </Button>

              {imapTestResult && (
                <Alert variant={imapTestResult.ok ? "default" : "destructive"}>
                  {imapTestResult.ok ? (
                    <CheckCircle2 className="size-4 text-sage" />
                  ) : (
                    <XCircle className="size-4" />
                  )}
                  <AlertTitle>
                    {imapTestResult.ok ? "IMAP 连接正常" : "IMAP 连接失败"}
                  </AlertTitle>
                  <AlertDescription>{imapTestResult.message}</AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
                  <span className="flex size-7 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
                    <Bot className="size-3.5" />
                  </span>
                  CodeBuddy Agent SDK
                </CardTitle>
                {env?.codebuddyKeyConfigured ? (
                  <Badge className="border-[#D2DFCA] bg-sage-soft text-sage hover:bg-sage-soft">
                    已就绪
                  </Badge>
                ) : (
                  <Badge variant="secondary">未配置 Key</Badge>
                )}
              </div>
              <CardDescription className="flex flex-wrap items-center gap-1.5">
                <span>MCP (cmb_mail) · 当前模型</span>
                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                  {effectiveSyncModel}
                </code>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="flex items-center justify-between gap-3 sm:justify-start">
                  <Select
                    value={days}
                    onValueChange={(v) => {
                      daysDirtyRef.current = true;
                      setDays(v);
                    }}
                    disabled={syncing}
                  >
                    <SelectTrigger className="flex-1 rounded-full sm:w-[140px] sm:flex-none">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {syncDayOptions.map((d) => (
                        <SelectItem key={d} value={String(d)}>
                          回溯近 {d} 天
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="flex items-center gap-2">
                    <Switch
                      id="include-synced"
                      checked={includeSynced}
                      onCheckedChange={setIncludeSynced}
                      disabled={syncing}
                    />
                    <Label
                      htmlFor="include-synced"
                      className="cursor-pointer text-xs"
                    >
                      重扫已同步
                    </Label>
                  </div>
                </div>

                <Button
                  onClick={() => void handleStartSync()}
                  disabled={syncing}
                  className="w-full rounded-full px-5 sm:ml-auto sm:w-auto"
                >
                  {syncing ? (
                    <>
                      <Spinner className="size-4" />
                      同步解析中...
                    </>
                  ) : (
                    <>
                      <Play className="size-4" />
                      开始 AI 同步
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Live SSE Log Console */}
        <Card>
          <CardHeader className={showMobileLogsBody ? "pb-3" : "pb-0 md:pb-3"}>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
                <span className="flex size-7 items-center justify-center rounded-full bg-secondary text-foreground/80">
                  <Terminal className="size-3.5" />
                </span>
                <span>
                  实时同步日志
                  <span className="hidden text-muted-foreground sm:inline">
                    （Agent SDK + MCP 工具流）
                  </span>
                </span>
                {syncing && (
                  <span className="relative ml-0.5 flex size-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-75" />
                    <span className="relative inline-flex size-2 rounded-full bg-brand" />
                  </span>
                )}
              </CardTitle>
              {!syncing && logs.length === 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setMobileLogsOpen((v) => !v)}
                  className="rounded-full text-muted-foreground md:hidden"
                >
                  {mobileLogsOpen ? "收起" : "展开"}
                  <ChevronDown
                    className={`size-3.5 transition-transform duration-150 ${
                      mobileLogsOpen ? "rotate-180" : ""
                    }`}
                  />
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent
            className={showMobileLogsBody ? "block" : "hidden md:block"}
          >
            <ScrollArea className="h-[220px] rounded-xl border border-[#2D2C29] bg-[#191918] p-3.5 font-mono text-xs text-[#ECEAE2] sm:p-4">
              {logs.length === 0 ? (
                <div className="text-[#9E9B92]">
                  点击“开始 AI 同步”后，这里将实时显示 Agent 检索 QQ 邮箱、使用的模型、调用 MCP 工具以及本次 Token 消耗。
                </div>
              ) : (
                <div className="space-y-2">
                  {logs.map((log) => (
                    <motion.div
                      key={log.id}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                      className="flex min-w-0 gap-2 leading-relaxed"
                    >
                      <span className="shrink-0 text-[#8A877E]">
                        [{log.time}]
                      </span>
                      <span
                        className={`min-w-0 break-words break-all ${
                          log.kind === "error"
                            ? "text-[#E57D73]"
                            : log.kind === "done"
                              ? "font-semibold text-[#9BB884]"
                              : log.kind === "tool"
                                ? "text-[#89B4D8]"
                                : log.kind === "assistant"
                                  ? "whitespace-pre-wrap break-normal text-[#E5987B]"
                                  : "text-[#E8E6DC]"
                        }`}
                      >
                        {log.text}
                      </span>
                    </motion.div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        <SyncHistoryCards
          loadingHistory={loadingHistory}
          syncedEmails={syncedEmails}
          emailsPage={emailsPage}
          emailsTotal={emailsTotal}
          emailsBank={emailsBank}
          loadingEmailsPage={loadingEmailsPage}
          onFetchEmailsPage={onFetchEmailsPage}
          syncRuns={syncRuns}
          runsPage={runsPage}
          runsTotal={runsTotal}
          loadingRunsPage={loadingRunsPage}
          onFetchRunsPage={onFetchRunsPage}
        />
      </div>
    </EditorialSection>
  );
}
