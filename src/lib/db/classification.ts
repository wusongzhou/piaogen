export { isCreditTransaction } from "@/lib/billing";

export const REPAYMENT_KEYWORDS = [
  "自动还款",
  "约定还款",
  "购汇还款",
  "掌银还款",
  "本期还款",
  "还款存入",
  "支付宝还款",
  "微信还款",
  "转账还款",
  "网银还款",
] as const;

export function isRepaymentTransaction(
  transType: string,
  merchant?: string,
  rawDescription?: string | null
): boolean {
  if (transType.includes("还款")) return true;
  if (transType.includes("退") || transType.includes("返现")) return false;
  const combined = `${merchant ?? ""} ${rawDescription ?? ""}`;
  return REPAYMENT_KEYWORDS.some((kw) => combined.includes(kw));
}

const keywordGuards = REPAYMENT_KEYWORDS.map(
  (kw) =>
    `(COALESCE(merchant, '') || ' ' || COALESCE(raw_description, '')) NOT LIKE '%${kw}%'`
).join(" AND ");

/**
 * SQL predicate strictly equivalent to `!isRepaymentTransaction(trans_type, merchant, raw_description)`.
 */
export const NOT_REPAYMENT_SQL = `(trans_type NOT LIKE '%还款%' AND (trans_type LIKE '%退%' OR trans_type LIKE '%返现%' OR (${keywordGuards})))`;
