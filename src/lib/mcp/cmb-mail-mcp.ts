import { createSdkMcpServer, tool } from "@tencent-ai/agent-sdk";
import { z } from "zod";
import {
  getDashboardStats,
  listTransactions,
  saveDailyBillReport,
} from "@/lib/db";
import { fetchAndCleanEmail, searchCmbBillEmails } from "@/lib/mail/qq-imap";
import { BILL_CATEGORIES } from "@/lib/types";

export const SYNC_MCP_SERVER_NAME = "cmb_mail";
export const SYNC_ALLOWED_TOOLS = [
  `mcp__${SYNC_MCP_SERVER_NAME}__list_unsynced_cmb_emails`,
  `mcp__${SYNC_MCP_SERVER_NAME}__read_cmb_email_content`,
  `mcp__${SYNC_MCP_SERVER_NAME}__save_daily_bill_report`,
];

export const ANALYTICS_MCP_SERVER_NAME = "cmb_analytics";
export const ANALYTICS_ALLOWED_TOOLS = [
  `mcp__${ANALYTICS_MCP_SERVER_NAME}__get_bill_summary`,
  `mcp__${ANALYTICS_MCP_SERVER_NAME}__search_bill_transactions`,
];

export function createCmbSyncMcpServer() {
  const listUnsyncedEmailsTool = tool(
    "list_unsynced_cmb_emails",
    "连接 QQ 邮箱 IMAP 检索招商银行《每日信用管家》账单邮件列表，默认自动跳过已同步的邮件 UID。",
    {
      days: z
        .number()
        .int()
        .min(1)
        .max(365)
        .optional()
        .describe("回溯天数，例如 30 表示检索最近 30 天的邮件"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .optional()
        .describe("最多返回的邮件数量，默认 30"),
      includeSynced: z
        .boolean()
        .optional()
        .describe("是否包含已同步过的邮件，默认 false"),
    },
    async ({ days, limit, includeSynced }) => {
      const emails = await searchCmbBillEmails({
        days,
        limit,
        includeSynced,
      });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                count: emails.length,
                emails,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  const readEmailContentTool = tool(
    "read_cmb_email_content",
    "根据邮件 UID 读取并清洗招商银行《每日信用管家》邮件正文，提取额度和积分、消费明细纯文本。",
    {
      uid: z.number().int().positive().describe("邮件在 IMAP 中的 UID"),
    },
    async ({ uid }) => {
      const content = await fetchAndCleanEmail(uid);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(content, null, 2),
          },
        ],
      };
    }
  );

  const saveDailyBillReportTool = tool(
    "save_daily_bill_report",
    "将解析后的单封《每日信用管家》账单（包含可用额度、积分余额与每一笔消费明细）结构化写入 SQLite 数据库。",
    {
      emailUid: z.number().int().positive().describe("该邮件的 UID"),
      messageId: z.string().optional().describe("邮件 Message-ID"),
      subject: z.string().optional().describe("邮件主题"),
      emailDate: z.string().optional().describe("邮件发送时间（北京时间 ISO 字符串，如 2026-12-08T16:05:43+08:00）"),
      statementDate: z
        .string()
        .describe("账单消费所属日期，格式 YYYY-MM-DD，例如 2026-12-05"),
      availableCredit: z
        .number()
        .nullable()
        .optional()
        .describe("可用额度（元），例如 46707.31"),
      pointsBalance: z
        .number()
        .int()
        .nullable()
        .optional()
        .describe("积分余额，例如 1040"),
      transactions: z
        .array(
          z.object({
            transDate: z
              .string()
              .describe("交易日期，格式 YYYY-MM-DD，例如 2026-12-05"),
            transTime: z
              .string()
              .nullable()
              .optional()
              .describe("交易时间，格式 HH:MM:SS，例如 17:52:42"),
            currency: z.string().default("CNY").describe("币种，默认 CNY"),
            amount: z.number().describe("交易金额（正数）"),
            cardLast4: z
              .string()
              .nullable()
              .optional()
              .describe("信用卡卡号末四位，例如 4179"),
            transType: z
              .string()
              .default("消费")
              .describe("交易类型，如 消费、退款、分期"),
            channel: z
              .string()
              .nullable()
              .optional()
              .describe("支付渠道，如 财付通、抖音支付、支付宝、美团支付、京东支付、直接消费"),
            merchant: z
              .string()
              .describe("商户名称，已剥离支付渠道前缀，例如 馒馍园餐饮店"),
            category: z
              .enum(BILL_CATEGORIES)
              .default("其他")
              .describe("智能归类的消费类目"),
            rawDescription: z
              .string()
              .nullable()
              .optional()
              .describe("邮件中的原始消费描述，例如 尾号4179 消费 财付通-馒馍园餐饮店"),
            note: z.string().nullable().optional().describe("可选备注"),
          })
        )
        .describe("当天的交易明细列表；若当天无消费，传空数组 []"),
    },
    async (args) => {
      const result = saveDailyBillReport({
        emailUid: args.emailUid,
        messageId: args.messageId ?? null,
        subject: args.subject ?? "每日信用管家",
        emailDate: args.emailDate ?? null,
        statementDate: args.statementDate,
        availableCredit: args.availableCredit ?? null,
        pointsBalance: args.pointsBalance ?? null,
        transactions: args.transactions,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                ok: true,
                emailUid: args.emailUid,
                statementDate: args.statementDate,
                insertedCount: result.insertedCount,
                skippedCount: result.skippedCount,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  return createSdkMcpServer({
    name: SYNC_MCP_SERVER_NAME,
    version: "1.0.0",
    tools: [listUnsyncedEmailsTool, readEmailContentTool, saveDailyBillReportTool],
  });
}

export function createCmbAnalyticsMcpServer() {
  const getSummaryTool = tool(
    "get_bill_summary",
    "获取指定时间范围内的招商银行信用卡消费统计汇总，包括总金额、日均、各消费类目占比、各支付渠道占比、最新可用额度与积分。",
    {
      startDate: z.string().optional().describe("开始日期 YYYY-MM-DD"),
      endDate: z.string().optional().describe("结束日期 YYYY-MM-DD"),
      days: z.number().int().min(1).max(365).optional().describe("最近 N 天，例如 30"),
    },
    async ({ startDate, endDate, days }) => {
      const stats = getDashboardStats({
        startDate: startDate ?? null,
        endDate: endDate ?? null,
        days: days ?? null,
      });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                range: stats.range,
                kpis: stats.kpis,
                categoryBreakdown: stats.categoryBreakdown,
                channelBreakdown: stats.channelBreakdown,
                cardBreakdown: stats.cardBreakdown,
                dailySeries: stats.dailySeries.filter((d) => d.amount > 0),
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  const searchTransactionsTool = tool(
    "search_bill_transactions",
    "按商户关键词、消费分类、支付渠道或日期范围检索账单交易明细记录。",
    {
      keyword: z.string().optional().describe("商户名称或原始描述关键词"),
      category: z.string().optional().describe("消费类目，例如 餐饮美食"),
      channel: z.string().optional().describe("支付渠道，例如 财付通、抖音支付"),
      startDate: z.string().optional().describe("开始日期 YYYY-MM-DD"),
      endDate: z.string().optional().describe("结束日期 YYYY-MM-DD"),
      limit: z.number().int().min(1).max(100).optional().describe("返回条数上限，默认 30"),
    },
    async ({ keyword, category, channel, startDate, endDate, limit }) => {
      const res = listTransactions({
        keyword: keyword ?? null,
        category: category ?? null,
        channel: channel ?? null,
        startDate: startDate ?? null,
        endDate: endDate ?? null,
        page: 1,
        pageSize: limit ?? 30,
      });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                totalMatched: res.total,
                totalAmount: res.totalAmount,
                items: res.items,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  return createSdkMcpServer({
    name: ANALYTICS_MCP_SERVER_NAME,
    version: "1.0.0",
    tools: [getSummaryTool, searchTransactionsTool],
  });
}
