import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import * as cheerio from "cheerio";
import { getSettings, getSyncedEmailUids } from "@/lib/db";
import { formatChinaIso } from "@/lib/time";
import type { AppSettings, BankCode, StatementType } from "@/lib/types";
import { BANK_SHORT_LABELS } from "@/lib/types";

export interface ImapEnvConfig {
  user: string;
  pass: string;
  host: string;
  port: number;
}

export interface BillMailSource {
  bank: BankCode;
  label: string;
  statementType: StatementType;
  enabled: boolean;
  sender: string;
  subject: string;
  minLookbackDays: number;
}

export interface EmailSummaryItem {
  uid: number;
  messageId: string | null;
  bank: BankCode;
  statementType: StatementType;
  subject: string;
  date: string;
  from: string;
  alreadySynced: boolean;
}

export interface CleanedEmailContent {
  uid: number;
  messageId: string | null;
  bank: BankCode;
  statementType: StatementType;
  subject: string;
  date: string;
  from: string;
  cleanedText: string;
}

export interface ImapSourceTestResult {
  bank: BankCode;
  label: string;
  enabled: boolean;
  lookbackDays: number;
  matchingCount: number;
  latestSubject: string | null;
  latestDate: string | null;
}

export interface ImapTestResult {
  ok: boolean;
  emailMasked: string | null;
  totalInbox: number;
  matchingCount: number;
  latestSubject: string | null;
  latestDate: string | null;
  sources: ImapSourceTestResult[];
  error?: string;
}

export function getImapEnvConfig(): ImapEnvConfig {
  return {
    user: (process.env.QQ_EMAIL ?? "").trim(),
    pass: (process.env.QQ_IMAP_AUTH_CODE ?? "").trim(),
    host: (process.env.QQ_IMAP_HOST ?? "imap.qq.com").trim(),
    port: Number(process.env.QQ_IMAP_PORT ?? "993") || 993,
  };
}

export function maskEmail(email: string): string | null {
  if (!email) return null;
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  if (local.length <= 2) return `${local[0] ?? "*"}***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

export function getConfiguredMailSources(settings: AppSettings): BillMailSource[] {
  const abcDays = Number(settings.abc_sync_days) || 45;
  return [
    {
      bank: "cmb",
      label: BANK_SHORT_LABELS.cmb,
      statementType: "daily",
      enabled: settings.cmb_enabled !== "false",
      sender: settings.mail_sender.trim(),
      subject: settings.mail_subject.trim(),
      minLookbackDays: 1,
    },
    {
      bank: "abc",
      label: BANK_SHORT_LABELS.abc,
      statementType: "monthly",
      enabled: settings.abc_enabled !== "false",
      sender: settings.abc_mail_sender.trim(),
      subject: settings.abc_mail_subject.trim(),
      minLookbackDays: Math.min(365, Math.max(1, abcDays)),
    },
  ];
}

function inferBankFromMetadata(from: string, subject: string): BankCode {
  const lowerFrom = from.toLowerCase();
  if (
    lowerFrom.includes("abchina") ||
    subject.includes("农业银行") ||
    subject.includes("金穗信用卡")
  ) {
    return "abc";
  }
  return "cmb";
}

function createImapClient(cfg: ImapEnvConfig): ImapFlow {
  return new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: true,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
  });
}

function cleanBillHtml(html: string, bank: BankCode): string {
  const $ = cheerio.load(html);
  $("script, style, img, svg, noscript, title, meta, link").remove();

  $("br").replaceWith("\n");
  if (bank === "abc") {
    $("tr").each((_, el) => {
      $(el).append("\n");
    });
    $("p, div, li, h1, h2, h3, h4").each((_, el) => {
      $(el).append("\n");
    });
    $("td, th").each((_, el) => {
      $(el).append(" | ");
    });
  } else {
    $("tr, p, div, li, h1, h2, h3, h4").each((_, el) => {
      $(el).append("\n");
    });
    $("td, th").each((_, el) => {
      $(el).append(" ");
    });
  }

  const rawText = $.root().text();
  const noisePatterns = [
    /^立即添加>>?$/,
    /^咨询客服$/,
    /^快速还款$/,
    /^提额测评$/,
    /^积分礼遇$/,
    /^\(点击下图可获取明细\)$/,
    /^\|+$/,
  ];

  const lines = rawText
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/[\t\u00a0]+/g, " ")
        .replace(/ {2,}/g, " ")
        .replace(/^(\|\s*)+/, "")
        .replace(/(\s*\|)+$/, "")
        .trim()
    )
    .filter((line) => {
      if (!line) return false;
      return !noisePatterns.some((p) => p.test(line));
    });

  let joined = lines.join("\n");
  if (bank === "abc") {
    const tipIndex = joined.indexOf("\n温馨提示");
    if (tipIndex > 0) {
      joined = joined.slice(0, tipIndex).trim();
    }
    return joined.slice(0, 35000);
  }

  return joined.slice(0, 20000);
}

async function searchSingleSourceInLock(
  client: ImapFlow,
  source: BillMailSource,
  lookbackDays: number,
  syncedSet: Set<number>,
  includeSynced: boolean,
  fetchLimit: number
): Promise<EmailSummaryItem[]> {
  const since = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);
  const searchCriteria: Record<string, unknown> = { since };
  if (source.sender) {
    searchCriteria.from = source.sender;
  }

  const rawUids = (await client.search(searchCriteria, { uid: true })) || [];
  if (rawUids.length === 0) return [];

  const candidateUids = rawUids
    .filter((uid) => includeSynced || !syncedSet.has(uid))
    .slice(-fetchLimit);

  if (candidateUids.length === 0) return [];

  const matched: EmailSummaryItem[] = [];
  for await (const msg of client.fetch(
    candidateUids,
    { uid: true, envelope: true },
    { uid: true }
  )) {
    const subject = msg.envelope?.subject ?? "";
    const fromAddr =
      msg.envelope?.from?.map((f) => f.address ?? "").join(", ") ?? "";
    const senderOk =
      !source.sender ||
      fromAddr.toLowerCase().includes(source.sender.toLowerCase());
    const subjectOk = !source.subject || subject.includes(source.subject);

    if (senderOk && subjectOk) {
      matched.push({
        uid: msg.uid,
        messageId: msg.envelope?.messageId ?? null,
        bank: source.bank,
        statementType: source.statementType,
        subject,
        date: formatChinaIso(msg.envelope?.date),
        from: fromAddr,
        alreadySynced: syncedSet.has(msg.uid),
      });
    }
  }

  return matched.sort((a, b) => a.uid - b.uid);
}

export async function testImapConnection(): Promise<ImapTestResult> {
  const cfg = getImapEnvConfig();
  if (!cfg.user || !cfg.pass) {
    return {
      ok: false,
      emailMasked: maskEmail(cfg.user),
      totalInbox: 0,
      matchingCount: 0,
      latestSubject: null,
      latestDate: null,
      sources: [],
      error: "尚未配置 QQ_EMAIL 或 QQ_IMAP_AUTH_CODE 环境变量",
    };
  }

  const client = createImapClient(cfg);
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const totalInbox =
        typeof client.mailbox === "object" && client.mailbox
          ? client.mailbox.exists ?? 0
          : 0;
      const settings = getSettings();
      const configuredSources = getConfiguredMailSources(settings);
      const baseDays = Number(settings.default_sync_days) || 30;
      const emptySet = new Set<number>();

      const sourceResults: ImapSourceTestResult[] = [];
      let totalMatching = 0;
      let latestSubject: string | null = null;
      let latestDate: string | null = null;

      for (const source of configuredSources) {
        const lookbackDays = Math.max(baseDays, source.minLookbackDays);
        if (!source.enabled) {
          sourceResults.push({
            bank: source.bank,
            label: source.label,
            enabled: false,
            lookbackDays,
            matchingCount: 0,
            latestSubject: null,
            latestDate: null,
          });
          continue;
        }

        const matched = await searchSingleSourceInLock(
          client,
          source,
          lookbackDays,
          emptySet,
          true,
          40
        );
        const latest = matched.at(-1) ?? null;
        totalMatching += matched.length;
        if (latest && (!latestDate || latest.date > latestDate)) {
          latestDate = latest.date;
          latestSubject = latest.subject;
        }
        sourceResults.push({
          bank: source.bank,
          label: source.label,
          enabled: true,
          lookbackDays,
          matchingCount: matched.length,
          latestSubject: latest?.subject ?? null,
          latestDate: latest?.date ?? null,
        });
      }

      return {
        ok: true,
        emailMasked: maskEmail(cfg.user),
        totalInbox,
        matchingCount: totalMatching,
        latestSubject,
        latestDate,
        sources: sourceResults,
      };
    } finally {
      lock.release();
    }
  } catch (err) {
    return {
      ok: false,
      emailMasked: maskEmail(cfg.user),
      totalInbox: 0,
      matchingCount: 0,
      latestSubject: null,
      latestDate: null,
      sources: [],
      error: err instanceof Error ? err.message : "IMAP 连接失败",
    };
  } finally {
    await client.logout().catch(() => undefined);
  }
}

export async function searchBillEmails(options?: {
  days?: number;
  limit?: number;
  includeSynced?: boolean;
  bank?: BankCode | "all";
}): Promise<EmailSummaryItem[]> {
  const cfg = getImapEnvConfig();
  if (!cfg.user || !cfg.pass) {
    throw new Error("未配置 QQ_EMAIL 或 QQ_IMAP_AUTH_CODE，无法连接 QQ 邮箱");
  }

  const settings = getSettings();
  const baseDays = options?.days ?? (Number(settings.default_sync_days) || 30);
  const limit = Math.min(100, Math.max(1, options?.limit ?? 30));
  const includeSynced = options?.includeSynced ?? false;
  const bankFilter = options?.bank ?? "all";
  const syncedSet = includeSynced ? new Set<number>() : getSyncedEmailUids();

  const sources = getConfiguredMailSources(settings).filter(
    (s) => s.enabled && (bankFilter === "all" || s.bank === bankFilter)
  );
  if (sources.length === 0) return [];

  const client = createImapClient(cfg);
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const byUid = new Map<number, EmailSummaryItem>();
      for (const source of sources) {
        const lookbackDays = Math.max(baseDays, source.minLookbackDays);
        const items = await searchSingleSourceInLock(
          client,
          source,
          lookbackDays,
          syncedSet,
          includeSynced,
          limit * 2
        );
        for (const item of items) {
          if (!byUid.has(item.uid)) {
            byUid.set(item.uid, item);
          }
        }
      }

      return Array.from(byUid.values())
        .sort((a, b) => a.uid - b.uid)
        .slice(0, limit);
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
}

export const searchCmbBillEmails = searchBillEmails;

export async function fetchAndCleanEmail(
  uid: number,
  bankHint?: BankCode
): Promise<CleanedEmailContent> {
  const cfg = getImapEnvConfig();
  if (!cfg.user || !cfg.pass) {
    throw new Error("未配置 QQ_EMAIL 或 QQ_IMAP_AUTH_CODE");
  }

  const client = createImapClient(cfg);
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const msg = await client.fetchOne(
        String(uid),
        { uid: true, source: true, envelope: true },
        { uid: true }
      );
      if (!msg || !msg.source) {
        throw new Error(`未找到 UID=${uid} 的邮件内容`);
      }

      const parsed = await simpleParser(msg.source);
      const fromText =
        parsed.from?.text ??
        msg.envelope?.from?.map((f) => f.address ?? "").join(", ") ??
        "";
      const subject = parsed.subject ?? msg.envelope?.subject ?? "每日信用管家";
      const bank: BankCode = bankHint ?? inferBankFromMetadata(fromText, subject);
      const statementType: StatementType = bank === "abc" ? "monthly" : "daily";

      const htmlStr = typeof parsed.html === "string" ? parsed.html : "";
      const textStr = parsed.text ?? "";
      const maxLen = bank === "abc" ? 35000 : 20000;
      const cleanedText = htmlStr
        ? cleanBillHtml(htmlStr, bank)
        : textStr.replace(/\r\n/g, "\n").trim().slice(0, maxLen);

      return {
        uid,
        messageId: parsed.messageId ?? msg.envelope?.messageId ?? null,
        bank,
        statementType,
        subject,
        date: formatChinaIso(parsed.date ?? msg.envelope?.date),
        from: fromText,
        cleanedText,
      };
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
}
