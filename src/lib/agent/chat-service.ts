import { query } from "@tencent-ai/agent-sdk";
import { getSettings, recordAiUsage } from "@/lib/db";
import { ensureCodebuddyChinaEnv, hasCodebuddyAuth } from "@/lib/env";
import { nowChinaDate } from "@/lib/time";
import {
  ANALYTICS_ALLOWED_TOOLS,
  ANALYTICS_MCP_SERVER_NAME,
  createCmbAnalyticsMcpServer,
} from "@/lib/mcp/cmb-mail-mcp";
import type { AiUsageStats } from "@/lib/types";

export interface ChatTurnMessage {
  role: "user" | "assistant";
  content: string;
}

export async function streamBillAssistantReply(params: {
  question: string;
  history?: ChatTurnMessage[];
  onText: (chunk: string) => void;
  onTool?: (toolName: string) => void;
}): Promise<{ answer: string; usage?: AiUsageStats }> {
  if (!hasCodebuddyAuth()) {
    throw new Error("尚未配置 CODEBUDDY_API_KEY 环境变量且未检测到本地 CodeBuddy 登录凭证，无法启动 AI 账单助手。");
  }

  const settings = getSettings();
  const configuredModel = settings.chat_model.trim();
  let resolvedModel: string | null = configuredModel || null;
  let usageStats: AiUsageStats | undefined;

  const historyText = (params.history ?? [])
    .slice(-6)
    .map((m) => `${m.role === "user" ? "用户" : "助手"}: ${m.content}`)
    .join("\n");

  const prompt = `
你是用户的“票根”个人信用卡账单分析助手，现支持招商银行（《每日信用管家》日账单）与中国农业银行（《金穗信用卡电子对账单》月账单）的消费分析。
请只根据通过 \`get_bill_summary\` 和 \`search_bill_transactions\` 工具查询到的真实数据库记录来回答用户问题，严禁编造数字。
数据库中的 \`amount\` 字段已统一为人民币（CNY）口径；外币交易还会附带 \`original_currency\`（如 USD）、\`original_amount\`（原币金额）和 \`fx_source\`（汇率来源：\`estimated\` 为参考汇率估算，\`manual\` 为手动校准，\`bank_settled\` 为银行实结）。返现（如万事达返现）与退款会抵减净消费。
当前日期参考（北京时间）：${nowChinaDate()}。

${historyText ? `近期对话上下文：\n${historyText}\n\n` : ""}用户当前问题：${params.question}

请先调用工具查询所需数据（需要区分银行时可在工具中传 \`bank: "cmb" | "abc"\`），再用清晰、精炼、重点突出的中文 Markdown 回答，并遵循以下排版规范：
1. 开头先用引用块给出 1~2 句核心结论，例如：> **核心结论**：...
2. 关键金额保留两位小数并使用 \`**¥xx.xx**\` 加粗（前端会高亮关键金额）；涉及外币消费时，可同时注明原币金额（如 \`USD 3.49\`）及折合人民币参考值。
3. 展示多项数据对比时使用简洁的 Markdown 表格（每张表不超过 4 列），避免 10 行以上冗长的两列键值表；次要字段可用紧凑的列表或单行摘要概括。
4. 标题克制清晰（如 \`### 总体概况\`、\`### 消费结构\`、\`### 重点观察与建议\`），不使用花哨 Emoji。
`.trim();

  ensureCodebuddyChinaEnv();

  const mcpServer = createCmbAnalyticsMcpServer();
  let finalAnswer = "";

  const response = query({
    prompt,
    options: {
      cwd: process.cwd(),
      ...(configuredModel ? { model: configuredModel } : {}),
      mcpServers: {
        [ANALYTICS_MCP_SERVER_NAME]: mcpServer,
      },
      tools: [],
      allowedTools: ANALYTICS_ALLOWED_TOOLS,
      permissionMode: "bypassPermissions",
      allowDangerouslySkipPermissions: true,
      settingSources: [],
      persistSession: false,
      maxTurns: 12,
    },
  });

  for await (const msg of response) {
    if (msg.type === "system" && msg.subtype === "init") {
      if (msg.model) {
        resolvedModel = msg.model;
      }
    } else if (msg.type === "assistant") {
      if (!resolvedModel && msg.message.model) {
        resolvedModel = msg.message.model;
      }
      for (const block of msg.message.content) {
        if (block.type === "tool_use") {
          params.onTool?.(block.name);
        } else if (block.type === "text" && block.text) {
          finalAnswer = block.text;
          params.onText(block.text);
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
      if (msg.subtype === "success" && msg.result && !finalAnswer) {
        finalAnswer = msg.result;
        params.onText(msg.result);
      } else if (msg.is_error) {
        const errMsg =
          "errors" in msg && Array.isArray(msg.errors)
            ? msg.errors.join("; ")
            : "AI 查询失败";
        throw new Error(errMsg);
      }
    } else if (msg.type === "error") {
      throw new Error(msg.error || "CodeBuddy Agent SDK 返回错误");
    }
  }

  if (usageStats) {
    recordAiUsage({
      scene: "chat",
      usage: usageStats,
      summary: params.question.slice(0, 80),
    });
  }

  return { answer: finalAnswer, usage: usageStats };
}
