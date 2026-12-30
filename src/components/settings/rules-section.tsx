"use client";

import { useState } from "react";
import { Clock, Mail, Save } from "lucide-react";
import { toast } from "sonner";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import type { AppSettings, EnvReadiness } from "@/lib/types";

const CRON_PRESETS = [
  { value: "30 16 * * *", label: "每天 16:30" },
  { value: "0 17 * * *", label: "每天 17:00" },
  { value: "30 17 * * *", label: "每天 17:30" },
  { value: "0 18 * * *", label: "每天 18:00" },
  { value: "0 20 * * *", label: "每天 20:00" },
  { value: "0 17,21 * * *", label: "下午5点 & 晚9点" },
  { value: "0 9 * * *", label: "每天 09:00" },
] as const;

interface RulesSectionProps {
  env: EnvReadiness | null;
  settings: AppSettings;
  cronActive: boolean;
  loadingSettings: boolean;
  onSettingsChange: (updater: (prev: AppSettings) => AppSettings) => void;
  onCronSaved: (nextSettings: AppSettings, nextCronActive?: boolean) => void;
  onMailSaved: (nextSettings: AppSettings) => void;
}

export function RulesSection({
  env,
  settings,
  cronActive,
  loadingSettings,
  onSettingsChange,
  onCronSaved,
  onMailSaved,
}: RulesSectionProps) {
  const [savingCron, setSavingCron] = useState(false);
  const [savingMail, setSavingMail] = useState(false);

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
        onCronSaved(data.settings, data.cron?.active);
      }
      toast.success(`定时同步规则已保存（默认回溯 ${parsedDays} 天）`);
    } catch {
      toast.error("保存请求失败，请检查网络连接");
    } finally {
      setSavingCron(false);
    }
  }

  async function handleSaveMailSettings() {
    const parsedAbcDays = Number(settings.abc_sync_days.trim());
    if (
      !Number.isInteger(parsedAbcDays) ||
      parsedAbcDays < 1 ||
      parsedAbcDays > 365
    ) {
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
      if (data.settings) onMailSaved(data.settings);
      toast.success("多银行邮件匹配规则已保存");
    } catch {
      toast.error("保存请求失败，请检查网络连接");
    } finally {
      setSavingMail(false);
    }
  }

  return (
    <EditorialSection
      id="rules-section"
      title="定时任务与邮件规则"
      responsiveHeader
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
              <Label htmlFor="cron-enabled-switch" className="cursor-pointer text-sm">
                启用每日自动同步
              </Label>
              <Switch
                id="cron-enabled-switch"
                checked={settings.cron_enabled === "true"}
                onCheckedChange={(checked) =>
                  onSettingsChange((prev) => ({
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
                    onSettingsChange((prev) => ({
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
                    onSettingsChange((prev) => ({ ...prev, cron_expression: v }))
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
                  onSettingsChange((prev) => ({
                    ...prev,
                    default_sync_days: e.target.value,
                  }))
                }
                className="text-base sm:text-sm"
              />
            </div>

            <Button
              onClick={() => void handleSaveCronSettings()}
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
                <Label
                  htmlFor="cmb-enabled-switch"
                  className="flex cursor-pointer items-center gap-2"
                >
                  <span className="text-sm font-medium">招商银行</span>
                  <Badge variant="outline" size="sm" className="text-[10px]">
                    每日账单
                  </Badge>
                </Label>
                <Switch
                  id="cmb-enabled-switch"
                  checked={settings.cmb_enabled !== "false"}
                  onCheckedChange={(checked) =>
                    onSettingsChange((prev) => ({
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
                      onSettingsChange((prev) => ({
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
                      onSettingsChange((prev) => ({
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
                <Label
                  htmlFor="abc-enabled-switch"
                  className="flex cursor-pointer items-center gap-2"
                >
                  <span className="text-sm font-medium">农业银行</span>
                  <Badge variant="outline" size="sm" className="text-[10px]">
                    月度电子账单
                  </Badge>
                </Label>
                <Switch
                  id="abc-enabled-switch"
                  checked={settings.abc_enabled !== "false"}
                  onCheckedChange={(checked) =>
                    onSettingsChange((prev) => ({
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
                      onSettingsChange((prev) => ({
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
                      onSettingsChange((prev) => ({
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
                    onSettingsChange((prev) => ({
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
              onClick={() => void handleSaveMailSettings()}
              disabled={savingMail}
              className="w-full rounded-full"
            >
              <Save className="size-4" />
              {savingMail ? "保存中..." : "保存邮件匹配规则"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </EditorialSection>
  );
}
