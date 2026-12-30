export const BILL_CATEGORIES = [
  "餐饮美食",
  "交通出行",
  "日常购物",
  "生鲜超市",
  "生活缴费",
  "休闲娱乐",
  "医疗健康",
  "数码电器",
  "服饰美妆",
  "其他",
] as const;

export type BillCategory = (typeof BILL_CATEGORIES)[number];

export type BankCode = "cmb" | "abc";
export type StatementType = "daily" | "monthly";
export type FxSource = "bank_settled" | "estimated" | "manual";

export const BANK_LABELS: Record<BankCode, string> = {
  cmb: "招商银行",
  abc: "农业银行",
};

export const BANK_SHORT_LABELS: Record<BankCode, string> = {
  cmb: "招行",
  abc: "农行",
};

export interface TransactionRecord {
  id: number;
  email_uid: number;
  dedupe_key: string;
  bank: BankCode;
  trans_date: string;
  trans_time: string | null;
  currency: string;
  amount: number;
  original_currency: string | null;
  original_amount: number | null;
  exchange_rate: number | null;
  fx_source: FxSource | null;
  card_last4: string | null;
  trans_type: string;
  channel: string | null;
  merchant: string;
  category: string;
  raw_description: string | null;
  note: string | null;
  is_demo: number;
  created_at: string;
}

export interface SyncedEmailRecord {
  uid: number;
  message_id: string | null;
  bank: BankCode;
  statement_type: StatementType;
  subject: string | null;
  email_date: string | null;
  statement_date: string | null;
  available_credit: number | null;
  points_balance: number | null;
  tx_count: number;
  status: string;
  error_message: string | null;
  is_demo: number;
  synced_at: string;
}

export interface AiUsageStats {
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  costUsd: number;
  durationMs: number;
  numTurns: number;
}

export interface AiUsageLogRecord {
  id: number;
  scene: "sync" | "chat";
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  cost_usd: number;
  num_turns: number;
  duration_ms: number;
  summary: string | null;
  created_at: string;
}

export interface AiUsageOverview {
  totals: {
    totalCalls: number;
    syncCalls: number;
    chatCalls: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheCreationTokens: number;
    totalTokens: number;
    totalCostUsd: number;
  };
  lastSyncModel: string | null;
  lastChatModel: string | null;
  recentLogs: AiUsageLogRecord[];
}

export interface CodebuddyModelOption {
  id: string;
  name: string;
  description?: string;
}

export interface SyncRunRecord {
  id: number;
  trigger_type: string;
  status: string;
  emails_found: number;
  emails_synced: number;
  transactions_saved: number;
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  cost_usd: number;
  duration_ms: number;
  num_turns: number;
  log: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface AppSettings {
  cron_enabled: string;
  cron_expression: string;
  default_sync_days: string;
  mail_sender: string;
  mail_subject: string;
  cmb_enabled: string;
  abc_enabled: string;
  abc_mail_sender: string;
  abc_mail_subject: string;
  abc_sync_days: string;
  sync_model: string;
  chat_model: string;
}

export interface BankSnapshots {
  cmb: {
    availableCredit: number | null;
    pointsBalance: number | null;
    latestStatementDate: string | null;
    syncedEmails: number;
  };
  abc: {
    creditLimit: number | null;
    pointsBalance: number | null;
    latestStatementDate: string | null;
    syncedEmails: number;
  };
}

export interface DashboardStats {
  range: {
    startDate: string | null;
    endDate: string | null;
    days: number | null;
    bank: BankCode | "all";
  };
  kpis: {
    totalSpent: number;
    refundAmount: number;
    netSpent: number;
    txCount: number;
    dailyAvg: number;
    activeDays: number;
    availableCredit: number | null;
    pointsBalance: number | null;
    latestStatementDate: string | null;
    totalSyncedEmails: number;
  };
  bankSnapshots: BankSnapshots;
  dailySeries: Array<{
    date: string;
    amount: number;
    count: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    amount: number;
    count: number;
    percentage: number;
  }>;
  channelBreakdown: Array<{
    channel: string;
    amount: number;
    count: number;
    percentage: number;
  }>;
  cardBreakdown: Array<{
    cardLast4: string;
    amount: number;
    count: number;
  }>;
  creditHistory: Array<{
    date: string;
    availableCredit: number | null;
    pointsBalance: number | null;
  }>;
  recentTransactions: TransactionRecord[];
}

export interface EnvReadiness {
  qqEmailConfigured: boolean;
  qqEmailMasked: string | null;
  qqAuthCodeConfigured: boolean;
  codebuddyKeyConfigured: boolean;
  accessPasswordEnabled: boolean;
}

export type SyncStreamEvent =
  | { type: "status"; message: string; timestamp: string }
  | { type: "tool_use"; tool: string; input?: unknown; timestamp: string }
  | { type: "assistant"; text: string; timestamp: string }
  | {
      type: "done";
      runId: number;
      emailsFound: number;
      emailsSynced: number;
      transactionsSaved: number;
      summary: string;
      usage?: AiUsageStats;
      timestamp: string;
    }
  | { type: "error"; message: string; timestamp: string };

export type PetDewormingType = "both" | "external" | "internal";

export interface PetDewormingRecord {
  id: number;
  pet_name: string;
  deworm_type: PetDewormingType;
  brand: string | null;
  deworm_date: string;
  cycle_days: number;
  next_due_date: string;
  weight_kg: number | null;
  note: string | null;
  created_at: string;
}

export interface PetDewormingTrackStatus {
  latest: PetDewormingRecord | null;
  nextDueDate: string | null;
  daysRemaining: number | null;
  status: "none" | "ok" | "due_soon" | "overdue";
}

export interface PetDewormingSummary {
  petName: string;
  today: string;
  external: PetDewormingTrackStatus;
  internal: PetDewormingTrackStatus;
  urgent: {
    track: "external" | "internal";
    label: string;
    daysRemaining: number;
    nextDueDate: string;
    status: "due_soon" | "overdue";
  } | null;
  totalCount: number;
}

export interface FlashCapsuleRecord {
  id: number;
  title: string;
  tag: string | null;
  started_at: string;
  ended_at: string | null;
  duration_sec: number | null;
  created_at: string;
}

export interface FlashCapsuleSummary {
  today: string;
  active: FlashCapsuleRecord | null;
  todayCount: number;
  todayDurationSec: number;
  totalCount: number;
  tags: string[];
}
