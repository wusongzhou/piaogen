import { createSdkMcpServer, tool } from "@tencent-ai/agent-sdk";
import { z } from "zod";
import {
  getDashboardStats,
  isRepaymentTransaction,
  listTransactions,
  saveDailyBillReport,
  type SaveTransactionInput,
} from "@/lib/db";
import { getRateToCny } from "@/lib/fx";
import { fetchAndCleanEmail, searchBillEmails } from "@/lib/mail/qq-imap";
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
    "连接 QQ 邮箱 IMAP 检索已启用的信用卡账单邮件列表（招商银行《每日信用管家》与农业银行《金穗信用卡电子对账单》），自动跳过已同步的邮件 UID。",
    {
      days: z
        .number()
        .int()
        .min(1)
        .max(365)
        .optional()
        .describe("回溯天数，例如 30 表示检索最近 30 天的邮件（农行月账单源会自动采用至少配置的月度回溯天数）"),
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
      bank: z
        .enum(["all", "cmb", "abc"])
        .optional()
        .describe("筛选银行来源：all（默认全部）、cmb（招行）、abc（农行）"),
    },
    async ({ days, limit, includeSynced, bank }) => {
      const emails = await searchBillEmails({
        days,
        limit,
        includeSynced,
        bank: bank ?? "all",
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
    "根据邮件 UID 读取并清洗账单邮件正文（支持招行《每日信用管家》与农行《金穗信用卡电子对账单》），返回所属银行、账单周期类型、额度/积分及清洗后的纯文本明细。",
    {
      uid: z.number().int().positive().describe("邮件在 IMAP 中的 UID"),
      bank: z
        .enum(["cmb", "abc"])
        .optional()
        .describe("可选银行标识（cmb 或 abc），不传时自动根据发件人与主题识别"),
    },
    async ({ uid, bank }) => {
      const content = await fetchAndCleanEmail(uid, bank);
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
    "将解析后的单封信用卡账单（招行日账单或农行月账单，包含额度/积分与每一笔交易明细）结构化写入 SQLite 数据库；外币入账交易会由服务端自动按交易日汇率折算为人民币。",
    {
      emailUid: z.number().int().positive().describe("该邮件的 UID"),
      bank: z
        .enum(["cmb", "abc"])
        .default("cmb")
        .describe("所属银行：cmb（招商银行）或 abc（农业银行）"),
      statementType: z
        .enum(["daily", "monthly"])
        .default("daily")
        .describe("账单类型：daily（招行日报）或 monthly（农行月结单）"),
      messageId: z.string().optional().describe("邮件 Message-ID"),
      subject: z.string().optional().describe("邮件主题"),
      emailDate: z
        .string()
        .optional()
        .describe("邮件发送时间（北京时间 ISO 字符串，如 2026-12-08T16:05:43+08:00）"),
      statementDate: z
        .string()
        .describe("账单日期：招行为消费日期 YYYY-MM-DD；农行月账单为账单周期结束日 YYYY-MM-DD"),
      availableCredit: z
        .number()
        .nullable()
        .optional()
        .describe("可用额度或授信额度（人民币元），例如 46707.31"),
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
              .describe("交易时间，格式 HH:MM:SS（月账单无精确时间时传 null）"),
            currency: z
              .string()
              .default("CNY")
              .describe("入账结算币种，例如 CNY、USD（农行非美外币按入账币种 USD 传入）"),
            amount: z
              .number()
              .describe("入账结算币种的交易正数金额（绝对值）"),
            cnyAmount: z
              .number()
              .nullable()
              .optional()
              .describe("仅当账单本身明确给出已结人民币金额时传入；农行仅列 USD 时请留空或传 null，由服务端自动查汇率折算"),
            transOriginalCurrency: z
              .string()
              .nullable()
              .optional()
              .describe("原始消费币种（仅当交易币种与入账币种不同时填写，例如 HKD 消费以 USD 入账时填 HKD）"),
            transOriginalAmount: z
              .number()
              .nullable()
              .optional()
              .describe("原始消费币种金额（例如 21.00 HKD 填 21.00）"),
            cardLast4: z
              .string()
              .nullable()
              .optional()
              .describe("信用卡卡号末四位，例如 4179 或 0430"),
            transType: z
              .string()
              .default("消费")
              .describe("交易类型，如 消费、退款、返现、冲正、分期（不要传入还款记录）"),
            channel: z
              .string()
              .nullable()
              .optional()
              .describe("支付渠道，如 财付通、抖音支付、支付宝、美团支付、京东支付、多多支付、境外消费、直接消费"),
            merchant: z
              .string()
              .describe("商户名称，已剥离支付渠道前缀"),
            category: z
              .enum(BILL_CATEGORIES)
              .default("其他")
              .describe("智能归类的消费类目"),
            rawDescription: z
              .string()
              .nullable()
              .optional()
              .describe("邮件中的原始消费描述"),
            note: z.string().nullable().optional().describe("可选备注"),
          })
        )
        .describe("当封账单的交易明细列表（不含还款流水）；若无交易，传空数组 []"),
    },
    async (args) => {
      const preparedTransactions: SaveTransactionInput[] = [];
      let repaymentFiltered = 0;

      for (const tx of args.transactions) {
        if (
          isRepaymentTransaction(
            tx.transType ?? "消费",
            tx.merchant,
            tx.rawDescription
          )
        ) {
          repaymentFiltered += 1;
          continue;
        }

        const settCurrency = (tx.currency || "CNY").trim().toUpperCase();
        const absSettAmount = Math.abs(Number(tx.amount));

        const noteParts: string[] = [];
        if (tx.note && tx.note.trim()) {
          noteParts.push(tx.note.trim());
        }
        if (
          tx.transOriginalCurrency &&
          tx.transOriginalAmount != null &&
          Number.isFinite(Number(tx.transOriginalAmount))
        ) {
          const origCurr = tx.transOriginalCurrency.trim().toUpperCase();
          if (origCurr && origCurr !== settCurrency) {
            const origTag = `原交易 ${origCurr} ${Math.abs(Number(tx.transOriginalAmount)).toFixed(2)}`;
            if (!noteParts.some((p) => p.includes(origTag))) {
              noteParts.push(origTag);
            }
          }
        }
        const mergedNote = noteParts.length > 0 ? noteParts.join(" · ") : null;

        if (settCurrency === "CNY" || settCurrency === "RMB") {
          preparedTransactions.push({
            transDate: tx.transDate,
            transTime: tx.transTime ?? null,
            currency: "CNY",
            amount: absSettAmount,
            originalCurrency: null,
            originalAmount: null,
            exchangeRate: null,
            fxSource: null,
            cardLast4: tx.cardLast4 ?? null,
            transType: tx.transType ?? "消费",
            channel: tx.channel ?? "直接消费",
            merchant: tx.merchant,
            category: tx.category ?? "其他",
            rawDescription: tx.rawDescription ?? null,
            note: mergedNote,
          });
        } else if (
          tx.cnyAmount != null &&
          Number.isFinite(Number(tx.cnyAmount)) &&
          Number(tx.cnyAmount) > 0
        ) {
          const cnyAmt = Math.round(Math.abs(Number(tx.cnyAmount)) * 100) / 100;
          const rate =
            absSettAmount > 0
              ? Math.round((cnyAmt / absSettAmount) * 10000) / 10000
              : null;
          preparedTransactions.push({
            transDate: tx.transDate,
            transTime: tx.transTime ?? null,
            currency: "CNY",
            amount: cnyAmt,
            originalCurrency: settCurrency,
            originalAmount: absSettAmount,
            exchangeRate: rate,
            fxSource: "bank_settled",
            cardLast4: tx.cardLast4 ?? null,
            transType: tx.transType ?? "消费",
            channel: tx.channel ?? "直接消费",
            merchant: tx.merchant,
            category: tx.category ?? "其他",
            rawDescription: tx.rawDescription ?? null,
            note: mergedNote,
          });
        } else {
          const { rate, source } = await getRateToCny(settCurrency, tx.transDate);
          const cnyAmt = Math.round(absSettAmount * rate * 100) / 100;
          preparedTransactions.push({
            transDate: tx.transDate,
            transTime: tx.transTime ?? null,
            currency: "CNY",
            amount: cnyAmt,
            originalCurrency: settCurrency,
            originalAmount: absSettAmount,
            exchangeRate: rate,
            fxSource: source,
            cardLast4: tx.cardLast4 ?? null,
            transType: tx.transType ?? "消费",
            channel: tx.channel ?? "直接消费",
            merchant: tx.merchant,
            category: tx.category ?? "其他",
            rawDescription: tx.rawDescription ?? null,
            note: mergedNote,
          });
        }
      }

      const result = saveDailyBillReport({
        emailUid: args.emailUid,
        bank: args.bank ?? "cmb",
        statementType:
          args.statementType ?? (args.bank === "abc" ? "monthly" : "daily"),
        messageId: args.messageId ?? null,
        subject: args.subject,
        emailDate: args.emailDate ?? null,
        statementDate: args.statementDate,
        availableCredit: args.availableCredit ?? null,
        pointsBalance: args.pointsBalance ?? null,
        transactions: preparedTransactions,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                ok: true,
                emailUid: args.emailUid,
                bank: args.bank ?? "cmb",
                statementDate: args.statementDate,
                insertedCount: result.insertedCount,
                skippedCount: result.skippedCount,
                repaymentFiltered,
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
    "获取指定时间范围和银行的信用卡消费统计汇总（人民币口径），包括总支出、退款/返现、净支出、日均、各消费类目占比、各支付渠道占比、以及招行与农行的最新额度/积分快照。",
    {
      startDate: z.string().optional().describe("开始日期 YYYY-MM-DD"),
      endDate: z.string().optional().describe("结束日期 YYYY-MM-DD"),
      days: z.number().int().min(1).max(365).optional().describe("最近 N 天，例如 30"),
      bank: z
        .enum(["all", "cmb", "abc"])
        .optional()
        .describe("筛选银行：all（默认全部）、cmb（招行）、abc（农行）"),
    },
    async ({ startDate, endDate, days, bank }) => {
      const stats = getDashboardStats({
        startDate: startDate ?? null,
        endDate: endDate ?? null,
        days: days ?? null,
        bank: bank ?? "all",
      });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                range: stats.range,
                kpis: stats.kpis,
                bankSnapshots: stats.bankSnapshots,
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
    "按银行、商户关键词、消费分类、支付渠道或日期范围检索账单交易明细记录（含外币原币种与汇率来源信息）。",
    {
      bank: z
        .enum(["all", "cmb", "abc"])
        .optional()
        .describe("银行筛选：all（默认全部）、cmb（招行）、abc（农行）"),
      keyword: z.string().optional().describe("商户名称或原始描述关键词"),
      category: z.string().optional().describe("消费类目，例如 餐饮美食"),
      channel: z.string().optional().describe("支付渠道，例如 财付通、抖音支付、境外消费"),
      startDate: z.string().optional().describe("开始日期 YYYY-MM-DD"),
      endDate: z.string().optional().describe("结束日期 YYYY-MM-DD"),
      limit: z.number().int().min(1).max(100).optional().describe("返回条数上限，默认 30"),
    },
    async ({ bank, keyword, category, channel, startDate, endDate, limit }) => {
      const res = listTransactions({
        bank: bank ?? "all",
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
