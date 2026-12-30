"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  KeyRound,
  LogOut,
  Mail,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Terminal,
  XCircle,
} from "lucide-react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AnimatedNumber,
  EASE_EDITORIAL,
  Reveal,
} from "@/components/motion-primitives";
import { PageHeader } from "@/components/page-header";
import { formatChinaDateTime } from "@/lib/time";
import {
  BANK_SHORT_LABELS,
  type AiUsageLogRecord,
  type AiUsageOverview,
  type AppSettings,
  type BankCode,
  type CodebuddyModelOption,
  type EnvReadiness,
  type SyncRunRecord,
  type SyncStreamEvent,
  type SyncedEmailRecord,
} from "@/lib/types";

interface SettingsTabProps {
  env: EnvReadiness | null;
  refreshSignal: number;
  autoTriggerKey: number;
  onDataMutated: () => void;
  onLogout?: () => void;
}

interface LogLine {
  id: number;
  kind: "status" | "tool" | "assistant" | "done" | "error";
  text: string;
  time: string;
}

const DEFAULT_MODEL_SENTINEL = "__sdk_default__";

const HISTORY_PAGE_SIZE = 8;

const BASE_SYNC_DAY_OPTIONS = [1, 3, 7, 30, 90, 365] as const;

const CRON_PRESETS = [
  { value: "30 16 * * *", label: "每天 16:30" },
  { value: "0 17 * * *", label: "每天 17:00" },
  { value: "30 17 * * *", label: "每天 17:30" },
  { value: "0 18 * * *", label: "每天 18:00" },
  { value: "0 20 * * *", label: "每天 20:00" },
  { value: "0 17,21 * * *", label: "下午5点 & 晚9点" },
  { value: "0 9 * * *", label: "每天 09:00" },
] as const;

function formatTokens(n: number): string {
  return Math.round(n).toLocaleString("zh-CN");
}

function formatUsd(n: number): string {
  if (!n) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(3)}`;
}

function TablePager({
  page,
  pageSize,
  total,
  loading,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  loading?: boolean;
  onPageChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;

  return (
    <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
      <span className="tabular-nums">
        共 {total} 条 · 第 {page} / {totalPages} 页
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="h-7 rounded-full px-2.5"
          disabled={loading || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-3.5" />
          上一页
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="h-7 rounded-full px-2.5"
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          下一页
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}

function Section({
  id,
  title,
  description,
  action,
  children,
}: {
  id?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Reveal>
      <section
        id={id}
        className="scroll-mt-16 border-t border-border pt-5 sm:scroll-mt-20 sm:pt-10"
      >
        <div className="mb-3.5 flex flex-col gap-3 sm:mb-7 sm:flex-row sm:items-end sm:justify-between">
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

export function SettingsTab({
  env: initialEnv,
  refreshSignal,
  autoTriggerKey,
  onDataMutated,
  onLogout,
}: SettingsTabProps) {
  // Sync state
  const [days, setDays] = useState("30");
  const [includeSynced, setIncludeSynced] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [syncedEmails, setSyncedEmails] = useState<SyncedEmailRecord[]>([]);
  const [syncRuns, setSyncRuns] = useState<SyncRunRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [testingImap, setTestingImap] = useState(false);
  const [imapTestResult, setImapTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const logSeq = useRef(1);
  const lastAutoKey = useRef(autoTriggerKey);
  const daysDirtyRef = useRef(false);

  // Settings & AI models state
  const [settings, setSettings] = useState<AppSettings>({
    cron_enabled: "true",
    cron_expression: "0 17 * * *",
    default_sync_days: "30",
    mail_sender: "ccsvc@message.cmbchina.com",
    mail_subject: "每日信用管家",
    cmb_enabled: "true",
    abc_enabled: "true",
    abc_mail_sender: "e-statement@creditcard.abchina.com.cn",
    abc_mail_subject: "金穗信用卡电子对账单",
    abc_sync_days: "45",
    sync_model: "",
    chat_model: "",
  });
  const [env, setEnv] = useState<EnvReadiness | null>(initialEnv);
  const [cronActive, setCronActive] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingCron, setSavingCron] = useState(false);
  const [savingMail, setSavingMail] = useState(false);
  const [savingModels, setSavingModels] = useState(false);
  const [aiUsage, setAiUsage] = useState<AiUsageOverview | null>(null);
  const [availableModels, setAvailableModels] = useState<CodebuddyModelOption[]>([]);
  const [sdkDefaultModel, setSdkDefaultModel] = useState<string | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [totpStatus, setTotpStatus] = useState<{
    enabled: boolean;
    source: "env" | "db" | "none";
    remainingRecoveryCodes: number;
    enabledAt: string | null;
    authPasswordEnabled: boolean;
  } | null>(null);
  const [totpSetup, setTotpSetup] = useState<{
    secret: string;
    qrDataUrl: string;
    otpauthUrl: string;
  } | null>(null);
  const [totpConfirmCode, setTotpConfirmCode] = useState("");
  const [totpActionMode, setTotpActionMode] = useState<
    "none" | "regenerate" | "disable"
  >("none");
  const [totpManageCode, setTotpManageCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [totpBusy, setTotpBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [mobileLogsOpen, setMobileLogsOpen] = useState(false);
  const [emailsPage, setEmailsPage] = useState(1);
  const [emailsTotal, setEmailsTotal] = useState(0);
  const [emailsBank, setEmailsBank] = useState<BankCode | "all">("all");
  const [loadingEmailsPage, setLoadingEmailsPage] = useState(false);

  const [runsPage, setRunsPage] = useState(1);
  const [runsTotal, setRunsTotal] = useState(0);
  const [loadingRunsPage, setLoadingRunsPage] = useState(false);

  const [aiLogsPage, setAiLogsPage] = useState(1);
  const [aiLogsTotal, setAiLogsTotal] = useState(0);
  const [aiLogsScene, setAiLogsScene] = useState<"all" | "sync" | "chat">("all");
  const [loadingAiLogsPage, setLoadingAiLogsPage] = useState(false);

  const emailsPageRef = useRef(emailsPage);
  const emailsBankRef = useRef(emailsBank);
  const runsPageRef = useRef(runsPage);
  const aiLogsPageRef = useRef(aiLogsPage);
  const aiLogsSceneRef = useRef(aiLogsScene);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);

  useEffect(() => {
    emailsPageRef.current = emailsPage;
    emailsBankRef.current = emailsBank;
    runsPageRef.current = runsPage;
    aiLogsPageRef.current = aiLogsPage;
    aiLogsSceneRef.current = aiLogsScene;
  }, [emailsPage, emailsBank, runsPage, aiLogsPage, aiLogsScene]);

  const loadAllState = useCallback(async () => {
    try {
      const syncParams = new URLSearchParams({
        emailsPage: String(emailsPageRef.current),
        emailsPageSize: String(HISTORY_PAGE_SIZE),
        emailsBank: emailsBankRef.current,
        runsPage: String(runsPageRef.current),
        runsPageSize: String(HISTORY_PAGE_SIZE),
        aiLogsPage: String(aiLogsPageRef.current),
        aiLogsPageSize: String(HISTORY_PAGE_SIZE),
        aiLogsScene: aiLogsSceneRef.current,
      });

      const [syncRes, settingsRes, totpRes] = await Promise.all([
        fetch(`/api/sync?${syncParams.toString()}`),
        fetch("/api/settings"),
        fetch("/api/auth/2fa"),
      ]);

      let syncLoadedAiUsage = false;
      if (syncRes.ok) {
        const syncData = await syncRes.json();
        setSyncedEmails(syncData.syncedEmails ?? []);
        if (syncData.syncedEmailsPagination) {
          setEmailsTotal(syncData.syncedEmailsPagination.total ?? 0);
          setEmailsPage(syncData.syncedEmailsPagination.page ?? 1);
        } else {
          setEmailsTotal((syncData.syncedEmails ?? []).length);
        }

        setSyncRuns(syncData.syncRuns ?? []);
        if (syncData.syncRunsPagination) {
          setRunsTotal(syncData.syncRunsPagination.total ?? 0);
          setRunsPage(syncData.syncRunsPagination.page ?? 1);
        } else {
          setRunsTotal((syncData.syncRuns ?? []).length);
        }

        if (syncData.env) setEnv(syncData.env);
        if (syncData.aiUsage) {
          setAiUsage(syncData.aiUsage);
          syncLoadedAiUsage = true;
        }
        if (syncData.aiLogsPagination) {
          setAiLogsTotal(syncData.aiLogsPagination.total ?? 0);
          setAiLogsPage(syncData.aiLogsPagination.page ?? 1);
        }
      }

      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        if (settingsData.settings) {
          setSettings(settingsData.settings);
          if (!daysDirtyRef.current && settingsData.settings.default_sync_days) {
            setDays(String(settingsData.settings.default_sync_days));
          }
        }
        if (settingsData.env) setEnv(settingsData.env);
        if (settingsData.cron) setCronActive(Boolean(settingsData.cron.active));
        if (!syncLoadedAiUsage && settingsData.aiUsage) {
          setAiUsage(settingsData.aiUsage);
        }
      }

      if (totpRes.ok) {
        const totpData = await totpRes.json();
        setTotpStatus(totpData);
      }
    } finally {
      setLoadingHistory(false);
      setLoadingSettings(false);
    }
  }, []);

  async function fetchEmailsPage(nextPage: number, nextBank: BankCode | "all" = emailsBank) {
    setLoadingEmailsPage(true);
    try {
      const sp = new URLSearchParams({
        section: "emails",
        page: String(nextPage),
        pageSize: String(HISTORY_PAGE_SIZE),
        bank: nextBank,
      });
      const res = await fetch(`/api/sync?${sp.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        items: SyncedEmailRecord[];
        total: number;
        page: number;
      };
      setSyncedEmails(data.items ?? []);
      setEmailsTotal(data.total ?? 0);
      setEmailsPage(data.page ?? nextPage);
      setEmailsBank(nextBank);
    } finally {
      setLoadingEmailsPage(false);
    }
  }

  async function fetchRunsPage(nextPage: number) {
    setLoadingRunsPage(true);
    try {
      const sp = new URLSearchParams({
        section: "runs",
        page: String(nextPage),
        pageSize: String(HISTORY_PAGE_SIZE),
      });
      const res = await fetch(`/api/sync?${sp.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        items: SyncRunRecord[];
        total: number;
        page: number;
      };
      setSyncRuns(data.items ?? []);
      setRunsTotal(data.total ?? 0);
      setRunsPage(data.page ?? nextPage);
    } finally {
      setLoadingRunsPage(false);
    }
  }

  async function fetchAiLogsPage(
    nextPage: number,
    nextScene: "all" | "sync" | "chat" = aiLogsScene
  ) {
    setLoadingAiLogsPage(true);
    try {
      const sp = new URLSearchParams({
        section: "aiLogs",
        page: String(nextPage),
        pageSize: String(HISTORY_PAGE_SIZE),
        scene: nextScene,
      });
      const res = await fetch(`/api/sync?${sp.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        items: AiUsageLogRecord[];
        total: number;
        page: number;
      };
      setAiUsage((prev) =>
        prev ? { ...prev, recentLogs: data.items ?? [] } : prev
      );
      setAiLogsTotal(data.total ?? 0);
      setAiLogsPage(data.page ?? nextPage);
      setAiLogsScene(nextScene);
    } finally {
      setLoadingAiLogsPage(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void loadAllState();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadAllState, refreshSignal]);

  const appendLog = useCallback((kind: LogLine["kind"], text: string) => {
    const time = new Date().toLocaleTimeString("zh-CN", { hour12: false });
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

      if (!res.body) {
        appendLog("error", "服务端未返回流式响应");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const chunk of parts) {
          const line = chunk.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          try {
            const evt = JSON.parse(line.slice(6)) as SyncStreamEvent;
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
              await loadAllState();
              onDataMutated();
            } else if (evt.type === "error") {
              appendLog("error", evt.message);
              toast.error(evt.message);
            }
          } catch {
            // ignore malformed sse frame
          }
        }
      }
    } catch (err) {
      appendLog(
        "error",
        err instanceof Error ? err.message : "同步请求发生网络错误"
      );
    } finally {
      setSyncing(false);
      await loadAllState();
    }
  }, [syncing, days, includeSynced, appendLog, loadAllState, onDataMutated]);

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
        setImapTestResult({
          ok: false,
          message: errMsg,
        });
        toast.error(errMsg);
      }
    } catch {
      setImapTestResult({ ok: false, message: "测试请求失败，请检查服务端状态" });
      toast.error("测试请求失败，请检查服务端状态");
    } finally {
      setTestingImap(false);
    }
  }

  async function handleFetchModels(forceRefresh = false) {
    setLoadingModels(true);
    try {
      const res = await fetch(
        `/api/ai/models${forceRefresh ? "?refresh=1" : ""}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error || "获取模型列表失败");
        return;
      }
      const nextModels = data.models ?? [];
      setSdkDefaultModel(data.defaultModel ?? null);
      setAvailableModels(nextModels);
      toast.success(`已拉取 ${nextModels.length} 个可用模型`);
    } catch {
      toast.error("请求模型列表失败，请检查服务端状态");
    } finally {
      setLoadingModels(false);
    }
  }

  async function handleSaveModels() {
    setSavingModels(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sync_model: settings.sync_model,
          chat_model: settings.chat_model,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "保存模型配置失败");
        return;
      }
      if (data.settings) setSettings(data.settings);
      toast.success("AI 模型配置已保存，下次同步或对话时生效");
    } catch {
      toast.error("保存模型配置请求失败");
    } finally {
      setSavingModels(false);
    }
  }

  async function handleSaveCronSettings() {
    const parsedDays = Number(settings.default_sync_days.trim());
    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 365) {
      toast.error("默认回溯天数必须为 1 到 365 之间的整数");
      return;
    }
    if (!settings.cron_expression.trim()) {
      toast.error("Cron 表达式不能为空");
      return;
    }

    setSavingCron(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cron_enabled: settings.cron_enabled,
          cron_expression: settings.cron_expression.trim(),
          default_sync_days: String(parsedDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "保存定时同步规则失败");
        return;
      }
      if (data.settings) {
        setSettings(data.settings);
        if (data.settings.default_sync_days) {
          daysDirtyRef.current = false;
          setDays(String(data.settings.default_sync_days));
        }
      }
      if (data.cron) setCronActive(Boolean(data.cron.active));
      toast.success(`定时同步规则已保存（默认回溯 ${parsedDays} 天）`);
    } catch {
      toast.error("保存请求失败，请检查网络连接");
    } finally {
      setSavingCron(false);
    }
  }

  async function handleSaveMailSettings() {
    const parsedAbcDays = Number(settings.abc_sync_days.trim());
    if (!Number.isInteger(parsedAbcDays) || parsedAbcDays < 1 || parsedAbcDays > 365) {
      toast.error("农行月账单回溯天数必须为 1 到 365 之间的整数");
      return;
    }

    setSavingMail(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cmb_enabled: settings.cmb_enabled,
          mail_sender: settings.mail_sender.trim(),
          mail_subject: settings.mail_subject.trim(),
          abc_enabled: settings.abc_enabled,
          abc_mail_sender: settings.abc_mail_sender.trim(),
          abc_mail_subject: settings.abc_mail_subject.trim(),
          abc_sync_days: String(parsedAbcDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "保存邮件匹配规则失败");
        return;
      }
      if (data.settings) setSettings(data.settings);
      toast.success("多银行邮件匹配规则已保存");
    } catch {
      toast.error("保存请求失败，请检查网络连接");
    } finally {
      setSavingMail(false);
    }
  }

  async function handleCopyText(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(label);
      toast.success("已复制到剪贴板");
      setTimeout(() => setCopiedKey((k) => (k === label ? null : k)), 1800);
    } catch {
      toast.error("复制失败，请手动复制");
    }
  }

  async function handleStartTotpSetup() {
    setTotpBusy(true);
    setRecoveryCodes(null);
    try {
      const res = await fetch("/api/auth/2fa/setup", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "生成绑定二维码失败");
        return;
      }
      setTotpSetup({
        secret: data.secret,
        qrDataUrl: data.qrDataUrl,
        otpauthUrl: data.otpauthUrl,
      });
      setTotpConfirmCode("");
      toast.info("请使用手机验证器扫描二维码完成绑定");
    } catch {
      toast.error("请求失败，请检查服务端状态");
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleConfirmEnableTotp(e: React.FormEvent) {
    e.preventDefault();
    setTotpBusy(true);
    try {
      const res = await fetch("/api/auth/2fa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: totpConfirmCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "验证失败");
        return;
      }
      setTotpSetup(null);
      setTotpConfirmCode("");
      setRecoveryCodes(data.recoveryCodes ?? []);
      toast.success("两步验证（TOTP）已开启，请妥善保存备用恢复码");
      await loadAllState();
    } catch {
      toast.error("启用请求失败，请重试");
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleManageTotpAction(e: React.FormEvent) {
    e.preventDefault();
    if (totpActionMode === "none") return;
    setTotpBusy(true);
    try {
      const endpoint =
        totpActionMode === "regenerate"
          ? "/api/auth/2fa/recovery"
          : "/api/auth/2fa/disable";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: totpManageCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "操作失败");
        return;
      }
      if (totpActionMode === "regenerate") {
        setRecoveryCodes(data.recoveryCodes ?? []);
        toast.success("已重新生成 8 个一次性备用恢复码，旧恢复码已作废");
      } else {
        setRecoveryCodes(null);
        toast.success("已关闭两步验证");
      }
      setTotpActionMode("none");
      setTotpManageCode("");
      await loadAllState();
    } catch {
      toast.error("请求失败，请稍后重试");
    } finally {
      setTotpBusy(false);
    }
  }

  const effectiveSyncModel =
    settings.sync_model.trim() ||
    aiUsage?.lastSyncModel ||
    sdkDefaultModel ||
    "SDK 默认";
  const effectiveChatModel =
    settings.chat_model.trim() ||
    aiUsage?.lastChatModel ||
    sdkDefaultModel ||
    "SDK 默认";

  const modelOptionList: CodebuddyModelOption[] = (() => {
    const map = new Map<string, CodebuddyModelOption>();
    for (const m of availableModels) {
      map.set(m.id, m);
    }
    for (const id of [
      sdkDefaultModel,
      settings.sync_model.trim(),
      settings.chat_model.trim(),
      aiUsage?.lastSyncModel,
      aiUsage?.lastChatModel,
    ]) {
      if (id && !map.has(id)) {
        map.set(id, { id, name: id });
      }
    }
    return Array.from(map.values());
  })();

  const syncDayOptions = Array.from(
    new Set(
      [
        ...BASE_SYNC_DAY_OPTIONS,
        Number(settings.default_sync_days),
        Number(days),
      ].filter((n) => Number.isInteger(n) && n >= 1 && n <= 365)
    )
  ).sort((a, b) => a - b);

  const showMobileLogsBody = syncing || logs.length > 0 || mobileLogsOpen;

  function scrollToSection(sectionId: string) {
    document
      .getElementById(sectionId)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="space-y-6 sm:space-y-16">
      {/* Mobile Quick Anchor Bar */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:hidden">
        {[
          { id: "sync-section", label: "账单同步" },
          { id: "ai-usage-section", label: "AI 模型" },
          { id: "rules-section", label: "定时与邮件" },
          { id: "security-section", label: "两步验证" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => scrollToSection(item.id)}
            className="shrink-0 cursor-pointer rounded-full border border-border/80 bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors active:scale-95 hover:text-foreground"
          >
            {item.label}
          </button>
        ))}
      </div>

      <PageHeader
        className="hidden sm:flex"
        eyebrow="设置"
        title="同步、模型与规则"
      />

      {/* 1. Sync & Connectors */}
      <Section
        id="sync-section"
        title="账单同步与连接"
      >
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
                  onClick={handleTestImap}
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
                    onClick={handleStartSync}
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
            <CardContent className={showMobileLogsBody ? "block" : "hidden md:block"}>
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

          {/* Synced Emails & Run History */}
          <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                <CardTitle className="font-serif text-lg font-medium">
                  已同步账单邮件
                </CardTitle>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { value: "all", label: "全部" },
                      { value: "cmb", label: "招行" },
                      { value: "abc", label: "农行" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={loadingEmailsPage}
                      onClick={() => void fetchEmailsPage(1, opt.value)}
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
                            <Badge variant="outline" size="sm" className="text-[10px]">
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
                        <TableHead>可用额度</TableHead>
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
                                <Badge variant="outline" size="sm" className="text-[10px]">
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
                  onPageChange={(p) => void fetchEmailsPage(p)}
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
                      return (
                        <div
                          key={run.id}
                          className="flex items-center justify-between gap-2 p-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline" size="sm" className="text-[10px]">
                                {run.trigger_type === "cron"
                                  ? "定时"
                                  : "手动"}
                              </Badge>
                              <Badge
                                size="sm"
                                className={`text-[10px] ${
                                  run.status === "success"
                                    ? "border-[#D2DFCA] bg-sage-soft text-sage hover:bg-sage-soft"
                                    : run.status === "error"
                                      ? "border-destructive/25 bg-destructive/10 text-destructive hover:bg-destructive/10"
                                      : ""
                                }`}
                                variant={
                                  run.status === "running"
                                    ? "secondary"
                                    : "outline"
                                }
                              >
                                {run.status === "success"
                                  ? "成功"
                                  : run.status === "error"
                                    ? "失败"
                                    : "运行中"}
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
                          return (
                            <TableRow key={run.id}>
                              <TableCell className="text-xs">
                                <div className="flex items-center gap-1.5">
                                  <Badge variant="outline" size="sm" className="text-[10px]">
                                    {run.trigger_type === "cron"
                                      ? "定时"
                                      : "手动"}
                                  </Badge>
                                  <Badge
                                    size="sm"
                                    className={`text-[10px] ${
                                      run.status === "success"
                                        ? "border-[#D2DFCA] bg-sage-soft text-sage hover:bg-sage-soft"
                                        : run.status === "error"
                                          ? "border-destructive/25 bg-destructive/10 text-destructive hover:bg-destructive/10"
                                          : ""
                                    }`}
                                    variant={
                                      run.status === "running"
                                        ? "secondary"
                                        : "outline"
                                    }
                                  >
                                    {run.status === "success"
                                      ? "成功"
                                      : run.status === "error"
                                        ? "失败"
                                        : "运行中"}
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
                  onPageChange={(p) => void fetchRunsPage(p)}
                />
              </CardContent>
            </Card>
          </div>
        </div>
      </Section>

      {/* 2. AI Model & Token Usage */}
      <Section
        id="ai-usage-section"
        title="AI 模型与 Token 消耗"
        action={
          <Button
            variant="outline"
            size="sm"
            className="w-full rounded-full sm:w-auto"
            onClick={() => handleFetchModels(true)}
            disabled={loadingModels}
          >
            {loadingModels ? (
              <>
                <Spinner className="size-3.5" />
                正在探测 SDK 模型...
              </>
            ) : (
              <>
                <Cpu className="size-3.5 text-brand-deep" />
                拉取 SDK 可用模型（不消耗 Token）
              </>
            )}
          </Button>
        }
      >
        <div className="space-y-10">
          {/* 4 borderless editorial stats */}
          <div className="grid grid-cols-2 gap-x-5 gap-y-6 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-4">
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">累计总 Token</p>
              <div className="mt-2 font-serif text-2xl font-medium tracking-tight tabular-nums text-foreground sm:text-3xl">
                <AnimatedNumber
                  value={aiUsage?.totals.totalTokens ?? 0}
                  format={(n) => formatTokens(n)}
                />
              </div>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-relaxed text-muted-foreground sm:block sm:truncate">
                <span className="whitespace-nowrap">
                  输入 {formatTokens(aiUsage?.totals.inputTokens ?? 0)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  输出 {formatTokens(aiUsage?.totals.outputTokens ?? 0)}
                </span>
                {(aiUsage?.totals.cacheReadTokens ?? 0) > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="whitespace-nowrap">
                      缓存 {formatTokens(aiUsage?.totals.cacheReadTokens ?? 0)}
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="min-w-0 lg:border-l lg:border-border lg:pl-8">
              <p className="text-sm text-muted-foreground">累计估算费用</p>
              <div className="mt-2 font-serif text-2xl font-medium tracking-tight tabular-nums text-foreground sm:text-3xl">
                {formatUsd(aiUsage?.totals.totalCostUsd ?? 0)}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:truncate">
                同步 {aiUsage?.totals.syncCalls ?? 0} 次 · 问答{" "}
                {aiUsage?.totals.chatCalls ?? 0} 次
              </p>
            </div>

            <div className="min-w-0 lg:border-l lg:border-border lg:pl-8">
              <p className="text-sm text-muted-foreground">邮件同步模型</p>
              <div className="mt-2 break-all font-mono text-[13px] leading-snug font-medium text-foreground sm:truncate sm:text-base">
                {effectiveSyncModel}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground sm:truncate">
                {settings.sync_model.trim()
                  ? "已手动指定"
                  : aiUsage?.lastSyncModel
                    ? "上次同步由 SDK 分配"
                    : "跟随 SDK 默认配置"}
              </p>
            </div>

            <div className="min-w-0 lg:border-l lg:border-border lg:pl-8">
              <p className="text-sm text-muted-foreground">AI 问答模型</p>
              <div className="mt-2 break-all font-mono text-[13px] leading-snug font-medium text-foreground sm:truncate sm:text-base">
                {effectiveChatModel}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground sm:truncate">
                {settings.chat_model.trim()
                  ? "已手动指定"
                  : aiUsage?.lastChatModel
                    ? "上次问答由 SDK 分配"
                    : "跟随 SDK 默认配置"}
              </p>
            </div>
          </div>

          {/* Model picker card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
                <span className="flex size-7 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
                  <Cpu className="size-3.5" />
                </span>
                模型路由配置
              </CardTitle>
              {sdkDefaultModel && (
                <CardDescription>
                  SDK 默认：{sdkDefaultModel} · {availableModels.length} 个可用模型
                </CardDescription>
              )}
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-2.5">
                  <Label htmlFor="sync-model-input">邮件同步模型（sync_model）</Label>
                  {modelOptionList.length > 0 && (
                    <Select
                      value={
                        settings.sync_model.trim() || DEFAULT_MODEL_SENTINEL
                      }
                      onValueChange={(v) =>
                        setSettings((prev) => ({
                          ...prev,
                          sync_model: v === DEFAULT_MODEL_SENTINEL ? "" : v,
                        }))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="跟随 SDK 默认模型" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={DEFAULT_MODEL_SENTINEL}>
                          跟随 SDK 默认{sdkDefaultModel ? ` (${sdkDefaultModel})` : ""}
                        </SelectItem>
                        {modelOptionList.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name !== m.id ? `${m.name} (${m.id})` : m.id}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Input
                    id="sync-model-input"
                    value={settings.sync_model}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        sync_model: e.target.value,
                      }))
                    }
                    placeholder="留空使用 SDK 默认，或填入模型 ID"
                    className="font-mono text-base sm:text-xs"
                  />
                </div>

                <div className="space-y-2.5">
                  <Label htmlFor="chat-model-input">
                    AI 账单助手模型（chat_model）
                  </Label>
                  {modelOptionList.length > 0 && (
                    <Select
                      value={
                        settings.chat_model.trim() || DEFAULT_MODEL_SENTINEL
                      }
                      onValueChange={(v) =>
                        setSettings((prev) => ({
                          ...prev,
                          chat_model: v === DEFAULT_MODEL_SENTINEL ? "" : v,
                        }))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="跟随 SDK 默认模型" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={DEFAULT_MODEL_SENTINEL}>
                          跟随 SDK 默认{sdkDefaultModel ? ` (${sdkDefaultModel})` : ""}
                        </SelectItem>
                        {modelOptionList.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name !== m.id ? `${m.name} (${m.id})` : m.id}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Input
                    id="chat-model-input"
                    value={settings.chat_model}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        chat_model: e.target.value,
                      }))
                    }
                    placeholder="留空使用 SDK 默认，或填入模型 ID"
                    className="font-mono text-base sm:text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <Button
                  onClick={handleSaveModels}
                  disabled={savingModels}
                  className="w-full rounded-full px-5 sm:w-auto"
                >
                  <Save className="size-4" />
                  {savingModels ? "保存中..." : "保存模型配置"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Recent AI usage logs */}
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <CardTitle className="font-serif text-lg font-medium">
                近期 AI 调用与 Token 明细
              </CardTitle>
              <div className="flex items-center gap-1">
                {(
                  [
                    { value: "all", label: "全部" },
                    { value: "sync", label: "同步" },
                    { value: "chat", label: "问答" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={loadingAiLogsPage}
                    onClick={() => void fetchAiLogsPage(1, opt.value)}
                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      aiLogsScene === opt.value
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
              <div
                className={`hidden overflow-hidden rounded-xl border border-border bg-card transition-opacity md:block ${
                  loadingAiLogsPage ? "opacity-60" : ""
                }`}
              >
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>场景</TableHead>
                      <TableHead>模型</TableHead>
                      <TableHead>摘要</TableHead>
                      <TableHead className="text-right">输入 / 输出 / 缓存</TableHead>
                      <TableHead className="text-right">费用 / 耗时</TableHead>
                      <TableHead className="text-right">时间</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!aiUsage || aiUsage.recentLogs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="p-2">
                          <Empty className="border-0 py-6">
                            <EmptyHeader>
                              <EmptyMedia variant="icon">
                                <Bot />
                              </EmptyMedia>
                              <EmptyTitle className="text-sm">
                                暂无 AI 调用记录
                              </EmptyTitle>
                            </EmptyHeader>
                          </Empty>
                        </TableCell>
                      </TableRow>
                    ) : (
                      aiUsage.recentLogs.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="text-xs">
                            <Badge
                              variant={
                                item.scene === "sync" ? "secondary" : "outline"
                              }
                            >
                              {item.scene === "sync" ? "邮件同步" : "AI 问答"}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-[140px] truncate font-mono text-xs text-foreground">
                            {item.model || "--"}
                          </TableCell>
                          <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
                            {item.summary || "--"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {formatTokens(item.input_tokens)} /{" "}
                            {formatTokens(item.output_tokens)}
                            {item.cache_read_tokens > 0
                              ? ` / ${formatTokens(item.cache_read_tokens)}`
                              : ""}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                            {formatUsd(item.cost_usd)} ·{" "}
                            {(item.duration_ms / 1000).toFixed(1)}s
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                            {item.created_at.slice(5)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile list */}
              <div
                className={`divide-y divide-border/70 rounded-xl border border-border bg-card transition-opacity md:hidden ${
                  loadingAiLogsPage ? "opacity-60" : ""
                }`}
              >
                {!aiUsage || aiUsage.recentLogs.length === 0 ? (
                  <Empty className="border-0 py-6">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Bot />
                      </EmptyMedia>
                      <EmptyTitle className="text-sm">暂无 AI 调用记录</EmptyTitle>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  aiUsage.recentLogs.map((item) => (
                    <div key={item.id} className="space-y-1.5 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={
                              item.scene === "sync" ? "secondary" : "outline"
                            }
                            size="sm"
                            className="text-[10px]"
                          >
                            {item.scene === "sync" ? "同步" : "问答"}
                          </Badge>
                          <span className="truncate font-mono text-[11px] font-medium">
                            {item.model || "--"}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                          {formatUsd(item.cost_usd)}
                        </span>
                      </div>
                      {item.summary && (
                        <p className="truncate text-muted-foreground">
                          {item.summary}
                        </p>
                      )}
                      <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-muted-foreground">
                        <span>
                          {formatTokens(item.input_tokens)} in /{" "}
                          {formatTokens(item.output_tokens)} out
                        </span>
                        <span>{item.created_at.slice(5)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <TablePager
                page={aiLogsPage}
                pageSize={HISTORY_PAGE_SIZE}
                total={aiLogsTotal}
                loading={loadingAiLogsPage}
                onPageChange={(p) => void fetchAiLogsPage(p)}
              />
            </CardContent>
          </Card>
        </div>
      </Section>

      {/* 3. Cron & Mail Rules */}
      <Section
        id="rules-section"
        title="定时任务与邮件规则"
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
                <span className="flex size-7 items-center justify-center rounded-full bg-secondary text-foreground/80">
                  <Clock className="size-3.5" />
                </span>
                自动同步定时任务（北京时间）
              </CardTitle>
              <CardDescription>
                当前调度器：{cronActive ? "运行中" : "已暂停"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-border/60 bg-secondary/55 p-3.5">
                <Label className="text-sm">启用每日自动同步</Label>
                <Switch
                  checked={settings.cron_enabled === "true"}
                  onCheckedChange={(checked) =>
                    setSettings((prev) => ({
                      ...prev,
                      cron_enabled: checked ? "true" : "false",
                    }))
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="cron-expr">Cron 表达式（Asia/Shanghai）</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="cron-expr"
                    value={settings.cron_expression}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        cron_expression: e.target.value,
                      }))
                    }
                    placeholder="0 17 * * *"
                    className="font-mono text-base sm:text-sm"
                  />
                  <Select
                    value={
                      CRON_PRESETS.some(
                        (p) => p.value === settings.cron_expression
                      )
                        ? settings.cron_expression
                        : undefined
                    }
                    onValueChange={(v) =>
                      setSettings((prev) => ({ ...prev, cron_expression: v }))
                    }
                  >
                    <SelectTrigger className="w-full sm:w-[150px]">
                      <SelectValue placeholder="常用预设" />
                    </SelectTrigger>
                    <SelectContent>
                      {CRON_PRESETS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="sync-days">默认回溯天数</Label>
                <Input
                  id="sync-days"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={365}
                  value={settings.default_sync_days}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      default_sync_days: e.target.value,
                    }))
                  }
                  className="text-base sm:text-sm"
                />
              </div>

              <Button
                onClick={handleSaveCronSettings}
                disabled={savingCron}
                className="w-full rounded-full"
              >
                <Save className="size-4" />
                {savingCron ? "保存中..." : "保存定时同步规则"}
              </Button>
            </CardContent>
          </Card>

          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
                <span className="flex size-7 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
                  <Mail className="size-3.5" />
                </span>
                邮件匹配规则与环境变量状态
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3 rounded-xl border border-border/60 bg-secondary/35 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">招商银行</span>
                    <Badge variant="outline" size="sm" className="text-[10px]">
                      每日账单
                    </Badge>
                  </div>
                  <Switch
                    checked={settings.cmb_enabled !== "false"}
                    onCheckedChange={(checked) =>
                      setSettings((prev) => ({
                        ...prev,
                        cmb_enabled: checked ? "true" : "false",
                      }))
                    }
                  />
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="mail-sender" className="text-xs">
                      发件人地址
                    </Label>
                    <Input
                      id="mail-sender"
                      value={settings.mail_sender}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          mail_sender: e.target.value,
                        }))
                      }
                      placeholder="ccsvc@message.cmbchina.com"
                      className="text-base sm:text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mail-subject" className="text-xs">
                      主题关键词
                    </Label>
                    <Input
                      id="mail-subject"
                      value={settings.mail_subject}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          mail_subject: e.target.value,
                        }))
                      }
                      placeholder="每日信用管家"
                      className="text-base sm:text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-border/60 bg-secondary/35 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">农业银行</span>
                    <Badge variant="outline" size="sm" className="text-[10px]">
                      月度电子账单
                    </Badge>
                  </div>
                  <Switch
                    checked={settings.abc_enabled !== "false"}
                    onCheckedChange={(checked) =>
                      setSettings((prev) => ({
                        ...prev,
                        abc_enabled: checked ? "true" : "false",
                      }))
                    }
                  />
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="abc-mail-sender" className="text-xs">
                      发件人地址
                    </Label>
                    <Input
                      id="abc-mail-sender"
                      value={settings.abc_mail_sender}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          abc_mail_sender: e.target.value,
                        }))
                      }
                      placeholder="e-statement@creditcard.abchina.com.cn"
                      className="text-base sm:text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="abc-mail-subject" className="text-xs">
                      主题关键词
                    </Label>
                    <Input
                      id="abc-mail-subject"
                      value={settings.abc_mail_subject}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          abc_mail_subject: e.target.value,
                        }))
                      }
                      placeholder="金穗信用卡电子对账单"
                      className="text-base sm:text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="abc-sync-days" className="text-xs">
                    月账单最低回溯天数
                  </Label>
                  <Input
                    id="abc-sync-days"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={365}
                    value={settings.abc_sync_days}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        abc_sync_days: e.target.value,
                      }))
                    }
                    className="text-base sm:text-xs"
                  />
                </div>
              </div>

              <Separator />

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-border/60 bg-secondary/55 p-3">
                  <div className="font-mono text-[11px] text-muted-foreground">
                    QQ_EMAIL
                  </div>
                  <div className="mt-1 font-medium text-foreground">
                    {loadingSettings && !env ? (
                      <Skeleton className="mt-0.5 h-4 w-24" />
                    ) : (
                      env?.qqEmailMasked ?? "未配置"
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-border/60 bg-secondary/55 p-3">
                  <div className="font-mono text-[11px] text-muted-foreground">
                    CODEBUDDY_API_KEY
                  </div>
                  <div className="mt-1 font-medium text-foreground">
                    {loadingSettings && !env ? (
                      <Skeleton className="mt-0.5 h-4 w-16" />
                    ) : env?.codebuddyKeyConfigured ? (
                      "已配置"
                    ) : (
                      "未配置"
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-border/60 bg-secondary/55 p-3">
                  <div className="font-mono text-[11px] text-muted-foreground">
                    QQ_IMAP_AUTH_CODE
                  </div>
                  <div className="mt-1 font-medium text-foreground">
                    {loadingSettings && !env ? (
                      <Skeleton className="mt-0.5 h-4 w-16" />
                    ) : env?.qqAuthCodeConfigured ? (
                      "已配置"
                    ) : (
                      "未配置"
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-border/60 bg-secondary/55 p-3">
                  <div className="text-[11px] text-muted-foreground">
                    访问密码保护
                  </div>
                  <div className="mt-1 font-medium text-foreground">
                    {loadingSettings && !env ? (
                      <Skeleton className="mt-0.5 h-4 w-20" />
                    ) : env?.accessPasswordEnabled ? (
                      "已开启"
                    ) : (
                      "未开启（本地模式）"
                    )}
                  </div>
                </div>
              </div>

              <Button
                onClick={handleSaveMailSettings}
                disabled={savingMail}
                className="w-full rounded-full"
              >
                <Save className="size-4" />
                {savingMail ? "保存中..." : "保存邮件匹配规则"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </Section>

      {/* 4. Security & Two-Factor Authentication (TOTP) */}
      <Section
        id="security-section"
        title="安全与两步验证（2FA）"
      >
        <div className="space-y-6">
          {totpStatus && !totpStatus.authPasswordEnabled && (
            <Alert className="border-[#E3C9BA] bg-[#FAF1EB] text-[#3D2419]">
              <AlertTriangle className="size-4 text-brand-deep" />
              <AlertTitle className="font-medium">
                当前未设置访问密码（本地免密模式）
              </AlertTitle>
              <AlertDescription className="text-xs leading-relaxed text-[#5D3F30] sm:text-sm">
                <p>
                  现在仍可提前扫码绑定两步验证器；待你在{" "}
                  <code className="rounded bg-[#EFE1D8] px-1.5 py-0.5 font-mono text-[11px] text-[#3D2419]">
                    .env
                  </code>{" "}
                  中配置{" "}
                  <code className="rounded bg-[#EFE1D8] px-1.5 py-0.5 font-mono text-[11px] text-[#3D2419]">
                    APP_ACCESS_PASSWORD
                  </code>{" "}
                  并重启后，登录时将自动触发“访问密码 + 6 位动态码”双因子校验。
                </p>
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-2.5 font-serif text-lg font-medium">
                  <span className="flex size-7 items-center justify-center rounded-full bg-brand-soft text-brand-deep">
                    <ShieldCheck className="size-3.5" />
                  </span>
                  TOTP 动态口令保护
                </CardTitle>
                {totpStatus?.enabled ? (
                  <Badge className="border-[#D2DFCA] bg-sage-soft text-sage hover:bg-sage-soft">
                    {totpStatus.source === "env"
                      ? "已开启（环境变量托管）"
                      : "已开启 TOTP"}
                  </Badge>
                ) : (
                  <Badge variant="secondary">未开启</Badge>
                )}
              </div>
              {totpStatus?.enabled && (
                <CardDescription>
                  {totpStatus.source === "env"
                    ? "当前通过服务器环境变量 APP_TOTP_SECRET 启用，不支持在网页端直接修改或关闭。"
                    : `启用时间：${totpStatus.enabledAt ?? "--"} · 剩余可用恢复码：${totpStatus.remainingRecoveryCodes} / 8`}
                </CardDescription>
              )}
            </CardHeader>

            <CardContent className="space-y-5">
              {/* Recovery codes display (shown right after enable or regenerate) */}
              {recoveryCodes && recoveryCodes.length > 0 && (
                <div className="space-y-3 rounded-xl border border-[#E3C9BA] bg-[#FAF1EB] p-4 text-[#3D2419]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-medium text-sm">
                      <KeyRound className="size-4 text-brand-deep" />
                      请立即保存你的 8 个一次性备用恢复码
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      className="rounded-full border-[#D6B7A5] bg-card px-3"
                      onClick={() =>
                        handleCopyText("recovery", recoveryCodes.join("\n"))
                      }
                    >
                      <Copy className="size-3" />
                      {copiedKey === "recovery" ? "已复制" : "复制全部恢复码"}
                    </Button>
                  </div>
                  <p className="text-xs text-[#5D3F30]">
                    每个恢复码仅可使用一次。当手机丢失或更换设备无法获取动态码时，可用恢复码登录（此处关闭后不再展示明文）。
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {recoveryCodes.map((rc) => (
                      <code
                        key={rc}
                        className="rounded-lg border border-[#E6D5C8] bg-card px-2.5 py-1.5 text-center font-mono text-xs font-medium tracking-wider text-foreground"
                      >
                        {rc}
                      </code>
                    ))}
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      className="rounded-full text-[#5D3F30]"
                      onClick={() => setRecoveryCodes(null)}
                    >
                      我已妥善保存，收起列表
                    </Button>
                  </div>
                </div>
              )}

              {/* Not enabled: start setup or confirm QR code */}
              {!totpStatus?.enabled && !totpSetup && (
                <Button
                  type="button"
                  onClick={handleStartTotpSetup}
                  disabled={totpBusy}
                  className="rounded-full px-5"
                >
                  {totpBusy ? (
                    <>
                      <Spinner className="size-4" />
                      正在生成密钥...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="size-4" />
                      开启两步验证
                    </>
                  )}
                </Button>
              )}

              {!totpStatus?.enabled && totpSetup && (
                <div className="grid gap-6 rounded-xl border border-border bg-secondary/35 p-4 sm:grid-cols-[200px_1fr] sm:p-5">
                  <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={totpSetup.qrDataUrl}
                      alt="两步验证绑定二维码"
                      width={176}
                      height={176}
                      className="size-44 rounded-lg"
                    />
                  </div>

                  <form
                    onSubmit={handleConfirmEnableTotp}
                    className="flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="text-sm font-medium text-foreground">
                        第 1 步：使用手机验证器扫码绑定
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        打开 iPhone「密码」App、Google Authenticator 或 Microsoft Authenticator 扫描左侧二维码；若无法扫码，可手动录入下方密钥：
                      </p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 truncate rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs text-foreground">
                          {totpSetup.secret}
                        </code>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="shrink-0 rounded-full"
                          onClick={() =>
                            handleCopyText("secret", totpSetup.secret)
                          }
                        >
                          <Copy className="size-3.5" />
                          {copiedKey === "secret" ? "已复制" : "复制"}
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <Label htmlFor="totp-confirm-code">
                        第 2 步：输入验证器显示的 6 位数字完成启用
                      </Label>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <InputOTP
                          id="totp-confirm-code"
                          maxLength={6}
                          inputMode="numeric"
                          pattern={REGEXP_ONLY_DIGITS}
                          value={totpConfirmCode}
                          onChange={setTotpConfirmCode}
                        >
                          <InputOTPGroup>
                            {Array.from({ length: 6 }).map((_, idx) => (
                              <InputOTPSlot key={idx} index={idx} />
                            ))}
                          </InputOTPGroup>
                        </InputOTP>
                        <Button
                          type="submit"
                          disabled={totpBusy || totpConfirmCode.length < 6}
                          className="rounded-full px-5"
                        >
                          {totpBusy ? (
                            <>
                              <Spinner className="size-4" />
                              验证中...
                            </>
                          ) : (
                            "验证并启用"
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="rounded-full"
                          onClick={() => {
                            setTotpSetup(null);
                            setTotpConfirmCode("");
                          }}
                        >
                          取消
                        </Button>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {/* Enabled & DB-managed: regenerate recovery codes or disable */}
              {totpStatus?.enabled && totpStatus.source === "db" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      onClick={() => {
                        setTotpActionMode((m) =>
                          m === "regenerate" ? "none" : "regenerate"
                        );
                        setTotpManageCode("");
                      }}
                    >
                      <KeyRound className="size-3.5" />
                      重新生成恢复码
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full text-destructive hover:bg-destructive/5 hover:text-destructive"
                      onClick={() => {
                        setTotpActionMode((m) =>
                          m === "disable" ? "none" : "disable"
                        );
                        setTotpManageCode("");
                      }}
                    >
                      关闭两步验证
                    </Button>
                  </div>

                  {totpActionMode !== "none" && (
                    <form
                      onSubmit={handleManageTotpAction}
                      className="space-y-3 rounded-xl border border-border bg-secondary/35 p-4"
                    >
                      <Label htmlFor="totp-manage-code" className="text-xs">
                        {totpActionMode === "regenerate"
                          ? "请输入当前验证器 6 位动态码以重新生成 8 个恢复码（旧恢复码将立即失效）"
                          : "请输入当前 6 位动态码或恢复码以确认关闭两步验证"}
                      </Label>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        {totpActionMode === "regenerate" ? (
                          <InputOTP
                            id="totp-manage-code"
                            maxLength={6}
                            inputMode="numeric"
                            pattern={REGEXP_ONLY_DIGITS}
                            value={totpManageCode}
                            onChange={setTotpManageCode}
                          >
                            <InputOTPGroup>
                              {Array.from({ length: 6 }).map((_, idx) => (
                                <InputOTPSlot key={idx} index={idx} />
                              ))}
                            </InputOTPGroup>
                          </InputOTP>
                        ) : (
                          <Input
                            id="totp-manage-code"
                            type="text"
                            value={totpManageCode}
                            onChange={(e) => setTotpManageCode(e.target.value)}
                            placeholder="输入 6 位动态码或 XXXX-XXXX"
                            className="font-mono text-base sm:w-56 sm:text-sm"
                            required
                          />
                        )}
                        <Button
                          type="submit"
                          variant={
                            totpActionMode === "disable"
                              ? "destructive"
                              : "default"
                          }
                          disabled={
                            totpBusy ||
                            (totpActionMode === "regenerate"
                              ? totpManageCode.length < 6
                              : !totpManageCode.trim())
                          }
                          className="rounded-full px-5"
                        >
                          {totpBusy ? (
                            <>
                              <Spinner className="size-4" />
                              处理中...
                            </>
                          ) : totpActionMode === "regenerate" ? (
                            "确认重新生成"
                          ) : (
                            "确认关闭"
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="rounded-full"
                          onClick={() => {
                            setTotpActionMode("none");
                            setTotpManageCode("");
                          }}
                        >
                          取消
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </Section>

      {/* Mobile Account Logout Card */}
      {env?.accessPasswordEnabled && onLogout && (
        <div className="pt-2 sm:hidden">
          <div className="rounded-2xl border border-border/80 bg-card p-3.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLogoutDialogOpen(true)}
              className="h-10 w-full rounded-full border-destructive/25 text-destructive hover:bg-destructive/5 hover:text-destructive"
            >
              <LogOut className="size-4" />
              退出登录
            </Button>
          </div>

          <AlertDialog
            open={logoutDialogOpen}
            onOpenChange={setLogoutDialogOpen}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>确认退出登录？</AlertDialogTitle>
                <AlertDialogDescription>
                  退出后需要重新输入访问密钥才能查看账单数据。
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() => {
                    setLogoutDialogOpen(false);
                    onLogout();
                  }}
                >
                  确认退出
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
    </div>
  );
}
