"use client";

import { ArrowUpDown, Pencil, ReceiptText, Trash2 } from "lucide-react";
import { TxAmount } from "@/components/shared/tx-amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatMoney } from "@/lib/billing";
import {
  BANK_SHORT_LABELS,
  BILL_CATEGORIES,
  type TransactionRecord,
} from "@/lib/types";

export interface TransactionDateGroup {
  date: string;
  items: TransactionRecord[];
  daySpend: number;
}

interface TransactionsTableProps {
  items: TransactionRecord[];
  groupedByDate: TransactionDateGroup[];
  loading: boolean;
  sortBy: "trans_date" | "amount";
  onToggleSort: (col: "trans_date" | "amount") => void;
  onQuickCategoryChange: (txId: number, newCategory: string) => void;
  onEdit: (tx: TransactionRecord) => void;
  onDelete: (tx: TransactionRecord) => void;
}

export function TransactionsTable({
  items,
  groupedByDate,
  loading,
  sortBy,
  onToggleSort,
  onQuickCategoryChange,
  onEdit,
  onDelete,
}: TransactionsTableProps) {
  function renderMobileTxRow(tx: TransactionRecord) {
    return (
      <button
        key={tx.id}
        type="button"
        onClick={() => onEdit(tx)}
        className="w-full cursor-pointer px-3.5 py-3 text-left transition-colors active:bg-secondary/60"
      >
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-foreground">
            {tx.merchant}
          </span>
          <TxAmount
            tx={tx}
            showDebitSign
            className="shrink-0"
            amountClassName="font-serif text-[17px] leading-snug font-medium tabular-nums"
          />
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground tabular-nums">
          {BANK_SHORT_LABELS[tx.bank] ?? "招行"} ·{" "}
          {sortBy === "trans_date"
            ? tx.trans_time || tx.trans_date
            : `${tx.trans_date}${tx.trans_time ? ` ${tx.trans_time}` : ""}`}{" "}
          · {tx.category} · {tx.channel || "直接消费"}
          {tx.card_last4 ? ` · 尾号${tx.card_last4}` : ""}
        </p>
        {tx.note && (
          <p className="mt-1 truncate text-xs text-muted-foreground/90">
            备注：{tx.note}
          </p>
        )}
      </button>
    );
  }

  return (
    <>
      {/* Mobile Date-Grouped Card List (< md) */}
      <div
        className={`space-y-3 transition-opacity duration-150 md:hidden ${
          loading && items.length > 0 ? "opacity-65" : "opacity-100"
        }`}
      >
        {loading && items.length === 0 ? (
          <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/80 bg-card">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="space-y-2 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-5 w-16" />
                </div>
                <Skeleton className="h-3 w-48" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="overflow-hidden rounded-2xl border border-border/80 bg-card">
            <Empty className="border-0 py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ReceiptText />
                </EmptyMedia>
                <EmptyTitle className="text-base">
                  暂无符合条件的消费记录
                </EmptyTitle>
              </EmptyHeader>
            </Empty>
          </div>
        ) : sortBy === "trans_date" ? (
          groupedByDate.map((group) => (
            <div key={group.date} className="space-y-1">
              <div className="flex items-center justify-between px-1 pt-1 text-xs text-muted-foreground tabular-nums">
                <span className="font-medium">{group.date}</span>
                <span>
                  {group.items.length} 笔 · {group.daySpend < 0 ? "-" : ""}¥
                  {formatMoney(Math.abs(group.daySpend))}
                </span>
              </div>
              <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/80 bg-card">
                {group.items.map((tx) => renderMobileTxRow(tx))}
              </div>
            </div>
          ))
        ) : (
          <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/80 bg-card">
            {items.map((tx) => renderMobileTxRow(tx))}
          </div>
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div
        className={`hidden overflow-hidden rounded-xl border border-border bg-card transition-opacity duration-150 md:block ${
          loading && items.length > 0 ? "opacity-65" : "opacity-100"
        }`}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => onToggleSort("trans_date")}
                  className="-ml-2 px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  交易时间
                  <ArrowUpDown className="size-3.5" />
                </Button>
              </TableHead>
              <TableHead>商户 / 原始描述</TableHead>
              <TableHead>支付渠道</TableHead>
              <TableHead>卡尾号</TableHead>
              <TableHead>消费分类</TableHead>
              <TableHead className="text-right">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => onToggleSort("amount")}
                  className="-mr-2 px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  金额
                  <ArrowUpDown className="size-3.5" />
                </Button>
              </TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <TableRow key={idx}>
                  <TableCell>
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-20" />
                      <Skeleton className="h-3 w-12" />
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-52" />
                    </div>
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-3.5 w-14" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-7 w-24 rounded-lg" />
                  </TableCell>
                  <TableCell className="text-right">
                    <Skeleton className="ml-auto h-4 w-16" />
                  </TableCell>
                  <TableCell className="text-right">
                    <Skeleton className="ml-auto h-7 w-14" />
                  </TableCell>
                </TableRow>
              ))
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="p-4">
                  <Empty className="border-0 py-6">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <ReceiptText />
                      </EmptyMedia>
                      <EmptyTitle className="text-base">
                        暂无符合条件的消费记录
                      </EmptyTitle>
                    </EmptyHeader>
                  </Empty>
                </TableCell>
              </TableRow>
            ) : (
              items.map((tx) => {
                const categoryOptions = BILL_CATEGORIES.includes(
                  tx.category as (typeof BILL_CATEGORIES)[number]
                )
                  ? [...BILL_CATEGORIES]
                  : [...BILL_CATEGORIES, tx.category];

                return (
                  <TableRow key={tx.id}>
                    <TableCell className="text-xs tabular-nums">
                      <div className="text-sm font-medium">{tx.trans_date}</div>
                      <div className="text-muted-foreground">
                        {tx.trans_time ?? "--"}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[280px]">
                      <div className="truncate font-medium">{tx.merchant}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {tx.note ? `备注：${tx.note}` : tx.raw_description ?? ""}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" size="md">
                        {tx.channel || "直接消费"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums text-muted-foreground">
                      <span>{BANK_SHORT_LABELS[tx.bank] ?? "招行"}</span>
                      {tx.card_last4 ? ` · ${tx.card_last4}` : ""}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={tx.category}
                        onValueChange={(val) =>
                          onQuickCategoryChange(tx.id, val)
                        }
                      >
                        <SelectTrigger
                          size="xs"
                          className="w-[112px] rounded-full text-xs"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {categoryOptions.map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      <TxAmount tx={tx} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="rounded-full"
                              onClick={() => onEdit(tx)}
                              aria-label="编辑商户与备注"
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>编辑商户与备注</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="rounded-full text-muted-foreground hover:text-destructive"
                              onClick={() => onDelete(tx)}
                              aria-label="删除记录"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>删除记录</TooltipContent>
                        </Tooltip>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
