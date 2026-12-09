import { query } from "@tencent-ai/agent-sdk";
import {
  createSyncRun,
  finishSyncRun,
  getSettings,
  recordAiUsage,
} from "@/lib/db";
import { ensureCodebuddyChinaEnv, hasCodebuddyAuth } from "@/lib/env";
import { nowChinaIso } from "@/lib/time";
import {
  createCmbSyncMcpServer,
  SYNC_ALLOWED_TOOLS,
  SYNC_MCP_SERVER_NAME,
} from "@/lib/mcp/cmb-mail-mcp";
import type { AiUsageStats, SyncStreamEvent } from "@/lib/types";

declare global {
  var __cmbSyncRunning: boolean | undefined;
}

export function isSyncRunning(): boolean {
  return Boolean(globalThis.__cmbSyncRunning);
}

function nowIso(): string {
  return nowChinaIso();
}

export async function runCmbBillSync(options: {
  triggerType: "manual" | "cron";
  days?: number;
  limit?: number;
  includeSynced?: boolean;
  onEvent?: (event: SyncStreamEvent) => void;
}): Promise<{
  runId: number;
  emailsFound: number;
  emailsSynced: number;
  transactionsSaved: number;
  summary: string;
}> {
  if (globalThis.__cmbSyncRunning) {
    throw new Error("当前已有同步任务正在运行中，请等待完成后再试");
  }

  if (!process.env.QQ_EMAIL || !process.env.QQ_IMAP_AUTH_CODE) {
    throw new Error("请先配置 QQ_EMAIL 与 QQ_IMAP_AUTH_CODE 环境变量");
  }
  if (!hasCodebuddyAuth()) {
    throw new Error("请先配置 CODEBUDDY_API_KEY 环境变量（或完成本地 CodeBuddy CLI 登录）以运行 CodeBuddy Agent SDK");
  }

  globalThis.__cmbSyncRunning = true;
  const settings = getSettings();
  const days = options.days ?? (Number(settings.default_sync_days) || 30);
  const limit = options.limit ?? 30;
  const includeSynced = options.includeSynced ?? false;

  const runId = createSyncRun(options.triggerType);
  const logs: string[] = [];
  const emit = (event: SyncStreamEvent) => {
    const line =
      event.type === "status" || event.type === "error"
        ? `[${event.type}] ${event.message}`
        : event.type === "tool_use"
          ? `[tool_use] ${event.tool}`
          : event.type === "assistant"
            ? `[assistant] ${event.text}`
            : `[done] ${event.summary}`;
    logs.push(line);
    options.onEvent?.(event);
  };

  let emailsFound = 0;
  let emailsSynced = 0;
  let transactionsSaved = 0;
  let finalSummary = "";
  const configuredModel = settings.sync_model.trim();
  let resolvedModel: string | null = configuredModel || null;
  let usageStats: AiUsageStats | undefined;

  try {
    emit({
      type: "status",
      message: `启动 CodeBuddy Agent SDK${configuredModel ? `（指定模型：${configuredModel}）` : "（使用 SDK 默认模型）"}，准备检索最近 ${days} 天的《每日信用管家》邮件...`,
      timestamp: nowIso(),
    });

    ensureCodebuddyChinaEnv();

    const mcpServer = createCmbSyncMcpServer();

    const prompt = `
你需要同步用户 QQ 邮箱中招商银行《每日信用管家》的信用卡账单邮件，并结构化入库。请严格按以下流程执行：

1. 先调用 \`list_unsynced_cmb_emails\`，参数：days=${days}, limit=${limit}, includeSynced=${includeSynced}。
2. 如果返回的 emails 数量为 0，直接用中文简明回复“最近 ${days} 天暂无需要同步的新账单邮件”。
3. 对于返回列表中的每一封邮件（按从旧到新顺序）：
   a) 调用 \`read_cmb_email_content\` 获取清洗后的邮件正文。
   b) 仔细解析以下信息：
      - \`statementDate\`：优先从正文 “YYYY/MM/DD 您的消费明细如下” 中提取日期并转为 YYYY-MM-DD；如果正文无消费明细行，则取邮件发送日期（工具返回的 \`date\` / \`emailDate\` 已为北京时间 \`+08:00\`）的前一天（YYYY-MM-DD）。
      - \`availableCredit\`：提取“可用额度 ¥xx,xxx.xx”中的数字（去掉逗号，保留小数）。
      - \`pointsBalance\`：提取“积分余额 x,xxx”中的整数（去掉逗号）。
      - \`transactions\`：提取每一笔消费记录。招行每日信用管家典型格式为：
        时间（如 17:52:42） + 币种与金额（如 CNY 14.00） + 描述（如 尾号4179 消费 财付通-馒馍园餐饮店）。
        请解析出：
        * \`transDate\`: 交易日期（与 statementDate 一致，YYYY-MM-DD）
        * \`transTime\`: HH:MM:SS
        * \`currency\`: 如 CNY
        * \`amount\`: 正数金额
        * \`cardLast4\`: 从“尾号XXXX”提取 4 位数字
        * \`transType\`: 默认“消费”，若描述含退款/退货/冲正等则为“退款”
        * \`channel\`: 若描述为“渠道-商户”（如 财付通-xxx、抖音支付-xxx、支付宝-xxx、美团支付-xxx、京东支付-xxx），提取前缀作为 channel；若无明显前缀则填“直接消费”
        * \`merchant\`: 剥离渠道前缀后的真实商户名称
        * \`category\`: 根据商户与消费场景，必须从以下 10 个固定类目中选一个最准确的：餐饮美食、交通出行、日常购物、生鲜超市、生活缴费、休闲娱乐、医疗健康、数码电器、服饰美妆、其他
        * \`rawDescription\`: 保留原始描述行
   c) 无论当天是否有消费明细（即使 transactions 为 []），都必须调用 \`save_daily_bill_report\` 保存该封邮件，这样才能记录最新的可用额度与积分并标记该邮件已同步！
4. 所有邮件处理完毕后，用中文输出一份清晰的同步汇总（处理了几封邮件、新增了多少笔交易、最新可用额度与积分）。
`.trim();

    const response = query({
      prompt,
      options: {
        cwd: process.cwd(),
        ...(configuredModel ? { model: configuredModel } : {}),
        mcpServers: {
          [SYNC_MCP_SERVER_NAME]: mcpServer,
        },
        tools: [],
        allowedTools: SYNC_ALLOWED_TOOLS,
        permissionMode: "bypassPermissions",
        allowDangerouslySkipPermissions: true,
        settingSources: [],
        persistSession: false,
        maxTurns: 40,
      },
    });

    for await (const msg of response) {
      if (msg.type === "system" && msg.subtype === "init") {
        if (msg.model) {
          resolvedModel = msg.model;
          emit({
            type: "status",
            message: `已连接模型：${msg.model}${msg.codebuddy_code_version ? `（CLI v${msg.codebuddy_code_version}）` : ""}`,
            timestamp: nowIso(),
          });
        }
      } else if (msg.type === "assistant") {
        if (!resolvedModel && msg.message.model) {
          resolvedModel = msg.message.model;
        }
        for (const block of msg.message.content) {
          if (block.type === "tool_use") {
            emit({
              type: "tool_use",
              tool: block.name,
              input: block.input,
              timestamp: nowIso(),
            });
            if (block.name.endsWith("read_cmb_email_content")) {
              emailsFound += 1;
            }
            if (block.name.endsWith("save_daily_bill_report")) {
              emailsSynced += 1;
              const inp = block.input as { transactions?: unknown[] } | undefined;
              if (Array.isArray(inp?.transactions)) {
                transactionsSaved += inp.transactions.length;
              }
            }
          } else if (block.type === "text" && block.text.trim()) {
            finalSummary = block.text.trim();
            emit({
              type: "assistant",
              text: finalSummary,
              timestamp: nowIso(),
            });
          }
        }
      } else if (msg.type === "result") {
        usageStats = {
          model: resolvedModel,
          inputTokens: msg.usage?.input_tokens ?? 0,
          outputTokens: msg.usage?.output_tokens ?? 0,
          cacheReadTokens: msg.usage?.cache_read_input_tokens ?? 0,
          cacheCreationTokens: msg.usage?.cache_creation_input_tokens ?? 0,
          costUsd: msg.total_cost_usd ?? 0,
          durationMs: msg.duration_ms ?? 0,
          numTurns: msg.num_turns ?? 0,
        };
        if (msg.subtype === "success" && msg.result) {
          finalSummary = msg.result;
        } else if (msg.is_error) {
          const errMsg =
            "errors" in msg && Array.isArray(msg.errors)
              ? msg.errors.join("; ")
              : "Agent 执行失败";
          throw new Error(errMsg);
        }
      } else if (msg.type === "error") {
        throw new Error(msg.error || "CodeBuddy Agent SDK 返回错误");
      }
    }

    const summaryText =
      finalSummary ||
      `同步完成：处理 ${emailsSynced} 封邮件，提取 ${transactionsSaved} 笔交易。`;

    if (usageStats) {
      recordAiUsage({
        scene: "sync",
        usage: usageStats,
        summary: `同步 ${emailsSynced} 封邮件 / ${transactionsSaved} 笔交易`,
      });
    }

    finishSyncRun(runId, {
      status: "success",
      emailsFound: Math.max(emailsFound, emailsSynced),
      emailsSynced,
      transactionsSaved,
      log: logs.join("\n"),
      usage: usageStats,
    });

    emit({
      type: "done",
      runId,
      emailsFound: Math.max(emailsFound, emailsSynced),
      emailsSynced,
      transactionsSaved,
      summary: summaryText,
      usage: usageStats,
      timestamp: nowIso(),
    });

    return {
      runId,
      emailsFound: Math.max(emailsFound, emailsSynced),
      emailsSynced,
      transactionsSaved,
      summary: summaryText,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "同步任务执行失败";
    emit({
      type: "error",
      message,
      timestamp: nowIso(),
    });
    finishSyncRun(runId, {
      status: "error",
      emailsFound,
      emailsSynced,
      transactionsSaved,
      log: logs.join("\n"),
      usage: usageStats,
    });
    throw err;
  } finally {
    globalThis.__cmbSyncRunning = false;
  }
}
