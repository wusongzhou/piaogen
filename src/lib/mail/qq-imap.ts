import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import * as cheerio from "cheerio";
import { getSettings, getSyncedEmailUids } from "@/lib/db";
import { formatChinaIso } from "@/lib/time";

export interface ImapEnvConfig {
  user: string;
  pass: string;
  host: string;
  port: number;
}

export interface EmailSummaryItem {
  uid: number;
  messageId: string | null;
  subject: string;
  date: string;
  from: string;
  alreadySynced: boolean;
}

export interface CleanedEmailContent {
  uid: number;
  messageId: string | null;
  subject: string;
  date: string;
  from: string;
  cleanedText: string;
}

export interface ImapTestResult {
  ok: boolean;
  emailMasked: string | null;
  totalInbox: number;
  matchingCount: number;
  latestSubject: string | null;
  latestDate: string | null;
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

function cleanBillHtml(html: string): string {
  const $ = cheerio.load(html);
  $("script, style, img, svg, noscript, title, meta, link").remove();

  $("br").replaceWith("\n");
  $("tr, p, div, li, h1, h2, h3, h4").each((_, el) => {
    $(el).append("\n");
  });
  $("td, th").each((_, el) => {
    $(el).append(" ");
  });

  const rawText = $.root().text();
  const noisePatterns = [
    /^立即添加>>?$/,
    /^咨询客服$/,
    /^快速还款$/,
    /^提额测评$/,
    /^积分礼遇$/,
    /^\(点击下图可获取明细\)$/,
  ];

  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/[\t\u00a0]+/g, " ").replace(/ {2,}/g, " ").trim())
    .filter((line) => {
      if (!line) return false;
      return !noisePatterns.some((p) => p.test(line));
    });

  return lines.join("\n").slice(0, 12000);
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
      error: "尚未配置 QQ_EMAIL 或 QQ_IMAP_AUTH_CODE 环境变量",
    };
  }

  const client = createImapClient(cfg);
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const totalInbox =
        typeof client.mailbox === "object" && client.mailbox ? client.mailbox.exists ?? 0 : 0;
      const settings = getSettings();
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const searchCriteria: Record<string, unknown> = { since };
      if (settings.mail_sender.trim()) {
        searchCriteria.from = settings.mail_sender.trim();
      }

      const uids = (await client.search(searchCriteria, { uid: true })) || [];
      let matchingCount = 0;
      let latestSubject: string | null = null;
      let latestDate: string | null = null;

      if (uids.length > 0) {
        const recentUids = uids.slice(-40);
        for await (const msg of client.fetch(
          recentUids,
          { uid: true, envelope: true },
          { uid: true }
        )) {
          const subject = msg.envelope?.subject ?? "";
          const fromAddr =
            msg.envelope?.from?.map((f) => f.address ?? "").join(", ") ?? "";
          const senderOk =
            !settings.mail_sender.trim() ||
            fromAddr.toLowerCase().includes(settings.mail_sender.trim().toLowerCase());
          const subjectOk =
            !settings.mail_subject.trim() ||
            subject.includes(settings.mail_subject.trim());

          if (senderOk && subjectOk) {
            matchingCount += 1;
            latestSubject = subject;
            latestDate = formatChinaIso(msg.envelope?.date);
          }
        }
      }

      return {
        ok: true,
        emailMasked: maskEmail(cfg.user),
        totalInbox,
        matchingCount,
        latestSubject,
        latestDate,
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
      error: err instanceof Error ? err.message : "IMAP 连接失败",
    };
  } finally {
    await client.logout().catch(() => undefined);
  }
}

export async function searchCmbBillEmails(options?: {
  days?: number;
  limit?: number;
  includeSynced?: boolean;
}): Promise<EmailSummaryItem[]> {
  const cfg = getImapEnvConfig();
  if (!cfg.user || !cfg.pass) {
    throw new Error("未配置 QQ_EMAIL 或 QQ_IMAP_AUTH_CODE，无法连接 QQ 邮箱");
  }

  const settings = getSettings();
  const days = options?.days ?? (Number(settings.default_sync_days) || 30);
  const limit = Math.min(100, Math.max(1, options?.limit ?? 30));
  const includeSynced = options?.includeSynced ?? false;
  const syncedSet = includeSynced ? new Set<number>() : getSyncedEmailUids();

  const client = createImapClient(cfg);
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const searchCriteria: Record<string, unknown> = { since };
      if (settings.mail_sender.trim()) {
        searchCriteria.from = settings.mail_sender.trim();
      }

      const rawUids = (await client.search(searchCriteria, { uid: true })) || [];
      if (rawUids.length === 0) return [];

      const candidateUids = rawUids
        .filter((uid) => includeSynced || !syncedSet.has(uid))
        .slice(-limit * 2);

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
          !settings.mail_sender.trim() ||
          fromAddr.toLowerCase().includes(settings.mail_sender.trim().toLowerCase());
        const subjectOk =
          !settings.mail_subject.trim() ||
          subject.includes(settings.mail_subject.trim());

        if (senderOk && subjectOk) {
          matched.push({
            uid: msg.uid,
            messageId: msg.envelope?.messageId ?? null,
            subject,
            date: formatChinaIso(msg.envelope?.date),
            from: fromAddr,
            alreadySynced: syncedSet.has(msg.uid),
          });
        }
      }

      return matched.sort((a, b) => a.uid - b.uid).slice(0, limit);
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
}

export async function fetchAndCleanEmail(uid: number): Promise<CleanedEmailContent> {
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
      const htmlStr = typeof parsed.html === "string" ? parsed.html : "";
      const textStr = parsed.text ?? "";
      const cleanedText = htmlStr
        ? cleanBillHtml(htmlStr)
        : textStr.replace(/\r\n/g, "\n").trim().slice(0, 12000);

      return {
        uid,
        messageId: parsed.messageId ?? msg.envelope?.messageId ?? null,
        subject: parsed.subject ?? msg.envelope?.subject ?? "每日信用管家",
        date: formatChinaIso(parsed.date ?? msg.envelope?.date),
        from:
          parsed.from?.text ??
          msg.envelope?.from?.map((f) => f.address ?? "").join(", ") ??
          "",
        cleanedText,
      };
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
}
