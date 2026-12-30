"use client";

import { isCreditTransaction } from "@/lib/billing";
import type { TransactionRecord } from "@/lib/types";
import { cn } from "@/lib/utils";

interface TxAmountProps {
  tx: Pick<
    TransactionRecord,
    | "amount"
    | "trans_type"
    | "original_currency"
    | "original_amount"
    | "fx_source"
  >;
  showDebitSign?: boolean;
  amountClassName?: string;
  subClassName?: string;
  className?: string;
}

export function TxAmount({
  tx,
  showDebitSign = false,
  amountClassName,
  subClassName,
  className,
}: TxAmountProps) {
  const credit = isCreditTransaction(tx.trans_type);
  const estimatedPrefix =
    tx.original_currency && tx.fx_source === "estimated" ? "≈ " : "";
  const sign = credit ? "+" : showDebitSign ? "-" : "";

  return (
    <div className={cn("text-right tabular-nums", className)}>
      <div
        className={cn(
          credit ? "text-sage" : "text-foreground",
          amountClassName
        )}
      >
        {sign}
        {estimatedPrefix}¥{Math.abs(tx.amount).toFixed(2)}
      </div>
      {tx.original_currency && tx.original_amount != null && (
        <div
          className={cn(
            "font-mono text-[11px] font-normal text-muted-foreground",
            subClassName
          )}
        >
          {tx.original_currency} {tx.original_amount.toFixed(2)}
        </div>
      )}
    </div>
  );
}
