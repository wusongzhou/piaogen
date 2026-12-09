import cron, { type ScheduledTask } from "node-cron";
import { getSettings } from "@/lib/db";
import { runCmbBillSync } from "@/lib/agent/sync-service";

declare global {
  var __cmbCronTask: ScheduledTask | undefined;
  var __cmbCronInitialized: boolean | undefined;
}

export function getCronStatus(): {
  enabled: boolean;
  expression: string;
  active: boolean;
  timezone: string;
} {
  const settings = getSettings();
  return {
    enabled: settings.cron_enabled === "true",
    expression: settings.cron_expression,
    active: Boolean(globalThis.__cmbCronTask),
    timezone: "Asia/Shanghai",
  };
}

export function reloadCronScheduler(): void {
  if (globalThis.__cmbCronTask) {
    globalThis.__cmbCronTask.stop();
    globalThis.__cmbCronTask = undefined;
  }

  const settings = getSettings();
  if (settings.cron_enabled !== "true") {
    return;
  }

  const expr = settings.cron_expression.trim();
  if (!cron.validate(expr)) {
    console.warn(`[Cron] 无效的 Cron 表达式: "${expr}"，已跳过定时任务注册`);
    return;
  }

  globalThis.__cmbCronTask = cron.schedule(
    expr,
    async () => {
      try {
        console.log(`[Cron] 开始定时同步招商银行《每日信用管家》邮件 (${expr})...`);
        const res = await runCmbBillSync({ triggerType: "cron" });
        console.log(
          `[Cron] 同步完成: emails=${res.emailsSynced}, tx=${res.transactionsSaved}`
        );
      } catch (err) {
        console.error("[Cron] 定时同步失败:", err);
      }
    },
    {
      timezone: "Asia/Shanghai",
    }
  );
}

export function initCronScheduler(): void {
  if (globalThis.__cmbCronInitialized) return;
  globalThis.__cmbCronInitialized = true;
  reloadCronScheduler();
}
