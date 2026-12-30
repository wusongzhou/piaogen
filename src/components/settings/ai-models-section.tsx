"use client";

import { useMemo, useState } from "react";
import { Bot, Cpu, Save } from "lucide-react";
import { toast } from "sonner";
import { AnimatedNumber } from "@/components/motion-primitives";
import {
  HISTORY_PAGE_SIZE,
  TablePager,
} from "@/components/settings/table-pager";
import { EditorialSection } from "@/components/shared/editorial-section";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatTokens, formatUsd } from "@/lib/billing";
import type {
  AiUsageOverview,
  AppSettings,
  CodebuddyModelOption,
} from "@/lib/types";

const DEFAULT_MODEL_SENTINEL = "__sdk_default__";

interface AiModelsSectionProps {
  settings: AppSettings;
  onSettingsChange: (updater: (prev: AppSettings) => AppSettings) => void;
  onSettingsSaved: (nextSettings: AppSettings) => void;
  aiUsage: AiUsageOverview | null;
  effectiveSyncModel: string;
  effectiveChatModel: string;
  sdkDefaultModel: string | null;
  onSdkDefaultModelChange: (model: string | null) => void;
  aiLogsPage: number;
  aiLogsTotal: number;
  aiLogsScene: "all" | "sync" | "chat";
  loadingAiLogsPage: boolean;
  onFetchAiLogsPage: (
    nextPage: number,
    nextScene?: "all" | "sync" | "chat"
  ) => Promise<void>;
}

export function AiModelsSection({
  settings,
  onSettingsChange,
  onSettingsSaved,
  aiUsage,
  effectiveSyncModel,
  effectiveChatModel,
  sdkDefaultModel,
  onSdkDefaultModelChange,
  aiLogsPage,
  aiLogsTotal,
  aiLogsScene,
  loadingAiLogsPage,
  onFetchAiLogsPage,
}: AiModelsSectionProps) {
  const [availableModels, setAvailableModels] = useState<CodebuddyModelOption[]>(
    []
  );
  const [loadingModels, setLoadingModels] = useState(false);
  const [savingModels, setSavingModels] = useState(false);

  const modelOptionList = useMemo<CodebuddyModelOption[]>(() => {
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
  }, [
    availableModels,
    sdkDefaultModel,
    settings.sync_model,
    settings.chat_model,
    aiUsage?.lastSyncModel,
    aiUsage?.lastChatModel,
  ]);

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
      onSdkDefaultModelChange(data.defaultModel ?? null);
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
      if (data.settings) onSettingsSaved(data.settings);
      toast.success("AI 模型配置已保存，下次同步或对话时生效");
    } catch {
      toast.error("保存模型配置请求失败");
    } finally {
      setSavingModels(false);
    }
  }

  return (
    <EditorialSection
      id="ai-usage-section"
      title="AI 模型与 Token 消耗"
      responsiveHeader
      action={
        <Button
          variant="outline"
          size="sm"
          className="w-full rounded-full sm:w-auto"
          onClick={() => void handleFetchModels(true)}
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
                <Label htmlFor="sync-model-input">
                  邮件同步模型（sync_model）
                </Label>
                {modelOptionList.length > 0 && (
                  <Select
                    value={settings.sync_model.trim() || DEFAULT_MODEL_SENTINEL}
                    onValueChange={(v) =>
                      onSettingsChange((prev) => ({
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
                        跟随 SDK 默认
                        {sdkDefaultModel ? ` (${sdkDefaultModel})` : ""}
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
                    onSettingsChange((prev) => ({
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
                    value={settings.chat_model.trim() || DEFAULT_MODEL_SENTINEL}
                    onValueChange={(v) =>
                      onSettingsChange((prev) => ({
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
                        跟随 SDK 默认
                        {sdkDefaultModel ? ` (${sdkDefaultModel})` : ""}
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
                    onSettingsChange((prev) => ({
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
                onClick={() => void handleSaveModels()}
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
                  onClick={() => void onFetchAiLogsPage(1, opt.value)}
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
                    <TableHead className="text-right">
                      输入 / 输出 / 缓存
                    </TableHead>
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
              onPageChange={(p) => void onFetchAiLogsPage(p)}
            />
          </CardContent>
        </Card>
      </div>
    </EditorialSection>
  );
}
