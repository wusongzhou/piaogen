"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import {
  AnimatedNumber,
  TypewriterText,
} from "@/components/motion-primitives";
import { PageHeader } from "@/components/page-header";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { TransactionEditDialog } from "@/components/transactions/transaction-edit-dialog";
import { TransactionsPagination } from "@/components/transactions/transactions-pagination";
import {
  TransactionsTable,
  type TransactionDateGroup,
} from "@/components/transactions/transactions-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatMoney, isCreditTransaction } from "@/lib/billing";
import {
  BANK_SHORT_LABELS,
  BILL_CATEGORIES,
  type BankCode,
  type TransactionRecord,
} from "@/lib/types";

interface TransactionsTabProps {
  refreshSignal: number;
  onDataMutated: () => void;
}

export function TransactionsTab({
  refreshSignal,
  onDataMutated,
}: TransactionsTabProps) {
  const [items, setItems] = useState<TransactionRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [loading, setLoading] = useState(true);

  const [keyword, setKeyword] = useState("");
  const [bank, setBank] = useState<BankCode | "all">("all");
  const [category, setCategory] = useState("all");
  const [channel, setChannel] = useState("all");
  const [cardLast4, setCardLast4] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sortBy, setSortBy] = useState<"trans_date" | "amount">("trans_date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [filterOptions, setFilterOptions] = useState<{
    banks: BankCode[];
    categories: string[];
    channels: string[];
    cards: string[];
  }>({ banks: [], categories: [], channels: [], cards: [] });

  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [deletingTx, setDeletingTx] = useState<TransactionRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const buildQueryString = useCallback(
    (includePage = true) => {
      const params = new URLSearchParams();
      if (keyword.trim()) params.set("keyword", keyword.trim());
      if (bank !== "all") params.set("bank", bank);
      if (category !== "all") params.set("category", category);
      if (channel !== "all") params.set("channel", channel);
      if (cardLast4 !== "all") params.set("cardLast4", cardLast4);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      params.set("sortBy", sortBy);
      params.set("sortDir", sortDir);
      if (includePage) {
        params.set("page", String(page));
        params.set("pageSize", String(pageSize));
      }
      return params.toString();
    },
    [
      keyword,
      bank,
      category,
      channel,
      cardLast4,
      startDate,
      endDate,
      sortBy,
      sortDir,
      page,
    ]
  );

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/transactions?${buildQueryString(true)}`);
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setTotalAmount(data.totalAmount ?? 0);
      if (data.filters) {
        setFilterOptions(data.filters);
      }
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void loadTransactions();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadTransactions, refreshSignal]);

  async function handleQuickCategoryChange(txId: number, newCategory: string) {
    try {
      const res = await fetch(`/api/transactions/${txId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: newCategory }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || "更新分类失败，请稍后重试");
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === txId ? { ...item, category: newCategory } : item
        )
      );
      toast.success("分类已更新");
      onDataMutated();
    } catch {
      toast.error("更新分类请求失败，请检查网络连接");
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTx || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/transactions/${deletingTx.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || "删除交易失败，请稍后重试");
        return;
      }
      setDeletingTx(null);
      toast.success("交易记录已删除");
      await loadTransactions();
      onDataMutated();
    } catch {
      toast.error("删除请求失败，请检查网络连接");
    } finally {
      setDeleting(false);
    }
  }

  function toggleSort(col: "trans_date" | "amount") {
    if (sortBy === col) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
    setPage(1);
  }

  const activeFilterCount =
    (bank !== "all" ? 1 : 0) +
    (category !== "all" ? 1 : 0) +
    (channel !== "all" ? 1 : 0) +
    (cardLast4 !== "all" ? 1 : 0) +
    (startDate || endDate ? 1 : 0);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const exportUrl = `/api/transactions/export?${buildQueryString(false)}`;

  const groupedByDate = useMemo<TransactionDateGroup[]>(() => {
    const groups: TransactionDateGroup[] = [];
    for (const tx of items) {
      const delta = isCreditTransaction(tx.trans_type, tx.amount)
        ? -Math.abs(tx.amount)
        : tx.amount;
      const last = groups[groups.length - 1];
      if (last && last.date === tx.trans_date) {
        last.items.push(tx);
        last.daySpend += delta;
      } else {
        groups.push({ date: tx.trans_date, items: [tx], daySpend: delta });
      }
    }
    return groups;
  }, [items]);

  return (
    <div className="space-y-4 sm:space-y-8">
      <PageHeader
        className="hidden sm:flex"
        eyebrow="消费明细"
        title={<TypewriterText text="每一笔，都有迹可循" />}
      />
      <Collapsible open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <Card className="border-0 bg-transparent py-0 sm:border sm:bg-card sm:py-6">
          <CardHeader className="px-0 pb-2 sm:px-6 sm:pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs text-muted-foreground sm:text-sm">
                  <span className="sm:hidden">
                    共{" "}
                    <span className="font-medium text-foreground">{total}</span>{" "}
                    笔 ·{" "}
                  </span>
                  <span className="hidden sm:inline">
                    共{" "}
                    <span className="font-medium text-foreground">{total}</span>{" "}
                    笔记录，合计{" "}
                  </span>
                  <span className="font-medium text-brand-deep tabular-nums">
                    <AnimatedNumber
                      value={totalAmount}
                      format={(n) => `¥${formatMoney(n)}`}
                    />
                  </span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <CollapsibleTrigger asChild>
                  <Button
                    variant="outline"
                    size="xs"
                    className="rounded-full px-2.5 md:hidden"
                  >
                    <SlidersHorizontal className="size-3.5" />
                    筛选
                    {activeFilterCount > 0 && (
                      <Badge
                        variant="secondary"
                        size="sm"
                        className="ml-0.5 h-4 min-w-4 px-1 text-[10px]"
                      >
                        {activeFilterCount}
                      </Badge>
                    )}
                  </Button>
                </CollapsibleTrigger>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="h-7 rounded-full px-2.5 text-xs sm:h-8 sm:px-3 sm:text-sm"
                >
                  <a href={exportUrl}>
                    <Download className="size-3.5" />
                    <span className="sm:hidden">导出</span>
                    <span className="hidden sm:inline">导出 CSV 表格</span>
                  </a>
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-3 px-0 sm:space-y-4 sm:px-6">
            {/* Search & filters warm oat toolbar */}
            <div className="grid gap-3 rounded-xl border border-border/60 bg-secondary/45 p-3 md:grid-cols-6">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-3 size-4 text-muted-foreground sm:top-2.5" />
                <Input
                  type="search"
                  enterKeyHint="search"
                  value={keyword}
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    setPage(1);
                  }}
                  placeholder="搜索商户名称、原始描述或备注..."
                  className="h-10 rounded-xl pl-9 text-base sm:h-9 sm:rounded-lg sm:text-sm"
                />
              </div>

              <CollapsibleContent
                forceMount
                className="grid grid-cols-2 gap-3 data-[state=closed]:hidden md:col-span-4 md:grid md:grid-cols-4 md:data-[state=closed]:grid"
              >
                <Select
                  value={category}
                  onValueChange={(v) => {
                    setCategory(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="消费分类" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部分类</SelectItem>
                    {Array.from(
                      new Set([...BILL_CATEGORIES, ...filterOptions.categories])
                    ).map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={channel}
                  onValueChange={(v) => {
                    setChannel(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="支付渠道" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部渠道</SelectItem>
                    {filterOptions.channels.map((ch) => (
                      <SelectItem key={ch} value={ch}>
                        {ch}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <DateRangePicker
                  startDate={startDate}
                  endDate={endDate}
                  onChange={({ startDate: nextStart, endDate: nextEnd }) => {
                    setStartDate(nextStart);
                    setEndDate(nextEnd);
                    setPage(1);
                  }}
                  placeholder="选择日期范围"
                  className="col-span-2"
                />
              </CollapsibleContent>
            </div>

            {/* Mobile Sort & Reset Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2 md:hidden">
              <ToggleGroup
                type="single"
                spacing={1.5}
                value={sortBy}
                onValueChange={(v) => {
                  if (!v) {
                    setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
                    setPage(1);
                    return;
                  }
                  setSortBy(v as "trans_date" | "amount");
                  setSortDir("desc");
                  setPage(1);
                }}
              >
                <ToggleGroupItem
                  value="trans_date"
                  variant="outline"
                  size="xs"
                  className="rounded-full px-3"
                >
                  按时间
                  {sortBy === "trans_date" &&
                    (sortDir === "desc" ? (
                      <ArrowDown className="size-3" />
                    ) : (
                      <ArrowUp className="size-3" />
                    ))}
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="amount"
                  variant="outline"
                  size="xs"
                  className="rounded-full px-3"
                >
                  按金额
                  {sortBy === "amount" &&
                    (sortDir === "desc" ? (
                      <ArrowDown className="size-3" />
                    ) : (
                      <ArrowUp className="size-3" />
                    ))}
                </ToggleGroupItem>
              </ToggleGroup>
              {activeFilterCount > 0 && (
                <Button
                  variant="ghost"
                  size="xs"
                  className="rounded-full text-muted-foreground"
                  onClick={() => {
                    setBank("all");
                    setCategory("all");
                    setChannel("all");
                    setCardLast4("all");
                    setStartDate("");
                    setEndDate("");
                    setPage(1);
                  }}
                >
                  重置筛选
                </Button>
              )}
            </div>

            {(filterOptions.banks.length > 1 || bank !== "all") && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 text-muted-foreground">按银行筛选：</span>
                <ToggleGroup
                  type="single"
                  spacing={1.5}
                  value={bank}
                  onValueChange={(v) => {
                    if (v) {
                      setBank(v as BankCode | "all");
                      setPage(1);
                    }
                  }}
                  className="flex flex-wrap"
                >
                  <ToggleGroupItem
                    value="all"
                    size="xs"
                    className="rounded-full px-3"
                  >
                    全部银行
                  </ToggleGroupItem>
                  {filterOptions.banks.map((b) => (
                    <ToggleGroupItem
                      key={b}
                      value={b}
                      size="xs"
                      className="rounded-full px-3"
                    >
                      {BANK_SHORT_LABELS[b] ?? b}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            )}

            {filterOptions.cards.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 text-muted-foreground">按卡尾号筛选：</span>
                <ToggleGroup
                  type="single"
                  spacing={1.5}
                  value={cardLast4}
                  onValueChange={(v) => {
                    if (v) {
                      setCardLast4(v);
                      setPage(1);
                    }
                  }}
                  className="flex flex-wrap"
                >
                  <ToggleGroupItem
                    value="all"
                    size="xs"
                    className="rounded-full px-3"
                  >
                    全部卡片
                  </ToggleGroupItem>
                  {filterOptions.cards.map((c) => (
                    <ToggleGroupItem
                      key={c}
                      value={c}
                      size="xs"
                      className="rounded-full px-3"
                    >
                      尾号 {c}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            )}

            <TransactionsTable
              items={items}
              groupedByDate={groupedByDate}
              loading={loading}
              sortBy={sortBy}
              onToggleSort={toggleSort}
              onQuickCategoryChange={(txId, cat) =>
                void handleQuickCategoryChange(txId, cat)
              }
              onEdit={setEditingTx}
              onDelete={setDeletingTx}
            />

            {total > pageSize && (
              <TransactionsPagination
                page={page}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            )}
          </CardContent>
        </Card>
      </Collapsible>

      <TransactionEditDialog
        tx={editingTx}
        onClose={() => setEditingTx(null)}
        onSaved={async () => {
          await loadTransactions();
          onDataMutated();
        }}
        onRequestDelete={setDeletingTx}
      />

      <ConfirmDeleteDialog
        open={Boolean(deletingTx)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeletingTx(null);
        }}
        title="确认删除这条消费记录？"
        description={
          deletingTx
            ? `即将删除「${deletingTx.merchant}」（¥${Math.abs(deletingTx.amount).toFixed(2)}，${deletingTx.trans_date}），删除后无法恢复。`
            : "删除后无法恢复。"
        }
        busy={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
