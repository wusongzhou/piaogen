"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { AiModelsSection } from "@/components/settings/ai-models-section";
import {
  AppUpdateSection,
  useIsAndroidApp,
} from "@/components/settings/app-update-section";
import { RulesSection } from "@/components/settings/rules-section";
import { SecurityTotpSection } from "@/components/settings/security-totp-section";
import { SyncSection } from "@/components/settings/sync-section";
import { HISTORY_PAGE_SIZE } from "@/components/settings/table-pager";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Button } from "@/components/ui/button";
import type {
  AiUsageLogRecord,
  AiUsageOverview,
  AppSettings,
  BankCode,
  EnvReadiness,
  SyncRunRecord,
  SyncedEmailRecord,
} from "@/lib/types";

interface SettingsTabProps {
  env: EnvReadiness | null;
  refreshSignal: number;
  autoTriggerKey: number;
  onDataMutated: () => void;
  onLogout?: () => void;
}

const DEFAULT_LOCAL_SETTINGS: AppSettings = {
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
};

const QUICK_ANCHORS = [
  { id: "sync-section", label: "账单同步" },
  { id: "ai-usage-section", label: "AI 模型" },
  { id: "rules-section", label: "定时与邮件" },
  { id: "security-section", label: "两步验证" },
] as const;

export function SettingsTab({
  env: initialEnv,
  refreshSignal,
  autoTriggerKey,
  onDataMutated,
  onLogout,
}: SettingsTabProps) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_LOCAL_SETTINGS);
  const [env, setEnv] = useState<EnvReadiness | null>(initialEnv);
  const [cronActive, setCronActive] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const [syncedEmails, setSyncedEmails] = useState<SyncedEmailRecord[]>([]);
  const [emailsPage, setEmailsPage] = useState(1);
  const [emailsTotal, setEmailsTotal] = useState(0);
  const [emailsBank, setEmailsBank] = useState<BankCode | "all">("all");
  const [loadingEmailsPage, setLoadingEmailsPage] = useState(false);

  const [syncRuns, setSyncRuns] = useState<SyncRunRecord[]>([]);
  const [runsPage, setRunsPage] = useState(1);
  const [runsTotal, setRunsTotal] = useState(0);
  const [loadingRunsPage, setLoadingRunsPage] = useState(false);

  const [aiUsage, setAiUsage] = useState<AiUsageOverview | null>(null);
  const [sdkDefaultModel, setSdkDefaultModel] = useState<string | null>(null);
  const [aiLogsPage, setAiLogsPage] = useState(1);
  const [aiLogsTotal, setAiLogsTotal] = useState(0);
  const [aiLogsScene, setAiLogsScene] = useState<"all" | "sync" | "chat">(
    "all"
  );
  const [loadingAiLogsPage, setLoadingAiLogsPage] = useState(false);

  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const isAndroidApp = useIsAndroidApp();

  const emailsPageRef = useRef(emailsPage);
  const emailsBankRef = useRef(emailsBank);
  const runsPageRef = useRef(runsPage);
  const aiLogsPageRef = useRef(aiLogsPage);
  const aiLogsSceneRef = useRef(aiLogsScene);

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

      const [syncRes, settingsRes] = await Promise.all([
        fetch(`/api/sync?${syncParams.toString()}`),
        fetch("/api/settings"),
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
        }
        if (settingsData.env) setEnv(settingsData.env);
        if (settingsData.cron) setCronActive(Boolean(settingsData.cron.active));
        if (!syncLoadedAiUsage && settingsData.aiUsage) {
          setAiUsage(settingsData.aiUsage);
        }
      }
    } finally {
      setLoadingHistory(false);
      setLoadingSettings(false);
    }
  }, []);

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

  async function fetchEmailsPage(
    nextPage: number,
    nextBank: BankCode | "all" = emailsBank
  ) {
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

  function scrollToSection(sectionId: string) {
    document
      .getElementById(sectionId)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="space-y-6 sm:space-y-16">
      {/* Mobile Quick Anchor Bar */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:hidden">
        {QUICK_ANCHORS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => scrollToSection(item.id)}
            className="shrink-0 cursor-pointer rounded-full border border-border/80 bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors active:scale-95 hover:text-foreground"
          >
            {item.label}
          </button>
        ))}
        {isAndroidApp && (
          <button
            type="button"
            onClick={() => scrollToSection("app-update-section")}
            className="shrink-0 cursor-pointer rounded-full border border-border/80 bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors active:scale-95 hover:text-foreground"
          >
            客户端更新
          </button>
        )}
      </div>

      <PageHeader
        className="hidden sm:flex"
        eyebrow="设置"
        title="同步、模型与规则"
      />

      <SyncSection
        env={env}
        effectiveSyncModel={effectiveSyncModel}
        defaultSyncDays={settings.default_sync_days}
        autoTriggerKey={autoTriggerKey}
        loadingHistory={loadingHistory}
        syncedEmails={syncedEmails}
        emailsPage={emailsPage}
        emailsTotal={emailsTotal}
        emailsBank={emailsBank}
        loadingEmailsPage={loadingEmailsPage}
        onFetchEmailsPage={fetchEmailsPage}
        syncRuns={syncRuns}
        runsPage={runsPage}
        runsTotal={runsTotal}
        loadingRunsPage={loadingRunsPage}
        onFetchRunsPage={fetchRunsPage}
        onSyncCompleted={loadAllState}
        onDataMutated={onDataMutated}
      />

      <AiModelsSection
        settings={settings}
        onSettingsChange={setSettings}
        onSettingsSaved={setSettings}
        aiUsage={aiUsage}
        effectiveSyncModel={effectiveSyncModel}
        effectiveChatModel={effectiveChatModel}
        sdkDefaultModel={sdkDefaultModel}
        onSdkDefaultModelChange={setSdkDefaultModel}
        aiLogsPage={aiLogsPage}
        aiLogsTotal={aiLogsTotal}
        aiLogsScene={aiLogsScene}
        loadingAiLogsPage={loadingAiLogsPage}
        onFetchAiLogsPage={fetchAiLogsPage}
      />

      <RulesSection
        env={env}
        settings={settings}
        cronActive={cronActive}
        loadingSettings={loadingSettings}
        onSettingsChange={setSettings}
        onCronSaved={(nextSettings, nextCronActive) => {
          setSettings(nextSettings);
          if (typeof nextCronActive === "boolean") {
            setCronActive(nextCronActive);
          }
        }}
        onMailSaved={setSettings}
      />

      <SecurityTotpSection refreshSignal={refreshSignal} />

      <AppUpdateSection />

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

          <ConfirmDeleteDialog
            open={logoutDialogOpen}
            onOpenChange={setLogoutDialogOpen}
            title="确认退出登录？"
            description="退出后需要重新输入访问密钥才能查看账单数据。"
            confirmLabel="确认退出"
            onConfirm={() => {
              setLogoutDialogOpen(false);
              onLogout();
            }}
          />
        </div>
      )}
    </div>
  );
}
