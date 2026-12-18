"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Pencil,
  ReceiptText,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { DateRangePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AnimatedNumber,
  TypewriterText,
} from "@/components/motion-primitives";
import { PageHeader } from "@/components/page-header";
import {
  BANK_SHORT_LABELS,
  BILL_CATEGORIES,
  type BankCode,
  type TransactionRecord,
} from "@/lib/types";

function isCreditTx(transType: string): boolean {
  return (
    transType.includes("退") ||
    transType.includes("返现") ||
    transType.includes("冲正")
  );
}

const FX_SOURCE_LABELS: Record<string, string> = {
  estimated: "参考汇率估算",
  manual: "已手动校准",
  bank_settled: "银行实结",
};

function getPageNumbers(
  current: number,
  totalPages: number
): (number | "ellipsis")[] {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set<number>([1, totalPages]);
  for (
    let p = Math.max(1, current - 1);
    p <= Math.min(totalPages, current + 1);
    p++
  ) {
    pages.add(p);
  }
  const sorted = Array.from(pages).sort((a, b) => a - b);
  const result: (number | "ellipsis")[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push("ellipsis");
    }
    result.push(sorted[i]);
  }
  return result;
}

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
  const [editMerchant, setEditMerchant] = useState("");
  const [editCategory, setEditCategory] = useState("其他");
  const [editNote, setEditNote] = useState("");
  const [editCnyAmount, setEditCnyAmount] = useState("");
  const [saving, setSaving] = useState(false);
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
    [keyword, bank, category, channel, cardLast4, startDate, endDate, sortBy, sortDir, page]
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

  function openEditDialog(tx: TransactionRecord) {
    setEditingTx(tx);
    setEditMerchant(tx.merchant);
    setEditCategory(tx.category);
    setEditNote(tx.note ?? "");
    setEditCnyAmount(Math.abs(tx.amount).toFixed(2));
  }

  async function handleSaveEdit() {
    if (!editingTx) return;
    const payload: {
      merchant: string;
      category: string;
      note: string | null;
      amount?: number;
    } = {
      merchant: editMerchant.trim() || editingTx.merchant,
      category: editCategory,
      note: editNote.trim() || null,
    };

    if (editingTx.original_currency) {
      const parsedAmount = Number(editCnyAmount);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        toast.error("请输入大于 0 的有效实付人民币金额");
        return;
      }
      if (Math.abs(parsedAmount - Math.abs(editingTx.amount)) >= 0.005) {
        payload.amount = Math.round(parsedAmount * 100) / 100;
      }
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/transactions/${editingTx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || "保存交易修改失败，请重试");
        return;
      }
      setEditingTx(null);
      toast.success("交易明细已更新");
      await loadTransactions();
      onDataMutated();
    } catch {
      toast.error("保存请求失败，请检查网络连接");
    } finally {
      setSaving(false);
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

  const groupedByDate = useMemo(() => {
    const groups: Array<{
      date: string;
      items: TransactionRecord[];
      daySpend: number;
    }> = [];
    for (const tx of items) {
      const delta =
        isCreditTx(tx.trans_type) || tx.amount < 0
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

  function renderMobileTxRow(tx: TransactionRecord) {
    const isRefund = isCreditTx(tx.trans_type);
    const isEstimated =
      Boolean(tx.original_currency) && tx.fx_source === "estimated";
    return (
      <button
        key={tx.id}
        type="button"
        onClick={() => openEditDialog(tx)}
        className="w-full cursor-pointer px-3.5 py-3 text-left transition-colors active:bg-secondary/60"
      >
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-foreground">
            {tx.merchant}
          </span>
          <div className="shrink-0 text-right">
            <span
              className={`font-serif text-[17px] leading-snug font-medium tabular-nums ${
                isRefund ? "text-sage" : "text-foreground"
              }`}
            >
              {isRefund ? "+" : "-"}
              {isEstimated ? "≈ " : ""}¥{Math.abs(tx.amount).toFixed(2)}
            </span>
            {tx.original_currency && tx.original_amount != null && (
              <div className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {tx.original_currency} {tx.original_amount.toFixed(2)}
              </div>
            )}
          </div>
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
                    共 <span className="font-medium text-foreground">{total}</span> 笔 ·{" "}
                  </span>
                  <span className="hidden sm:inline">
                    共 <span className="font-medium text-foreground">{total}</span> 笔记录，合计{" "}
                  </span>
                  <span className="font-medium text-brand-deep tabular-nums">
                    <AnimatedNumber
                      value={totalAmount}
                      format={(n) =>
                        `¥${n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      }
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

              {/* Collapsible on mobile, always inline on md+ */}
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
                      {group.items.length} 笔 ·{" "}
                      {group.daySpend < 0 ? "-" : ""}¥
                      {Math.abs(group.daySpend).toLocaleString("zh-CN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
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
                      onClick={() => toggleSort("trans_date")}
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
                      onClick={() => toggleSort("amount")}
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
                  items.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="text-xs tabular-nums">
                        <div className="text-sm font-medium">{tx.trans_date}</div>
                        <div className="text-muted-foreground">
                          {tx.trans_time ?? "--"}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[280px]">
                        <div className="truncate font-medium">
                          {tx.merchant}
                        </div>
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
                            handleQuickCategoryChange(tx.id, val)
                          }
                        >
                          <SelectTrigger size="xs" className="w-[112px] rounded-full text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {BILL_CATEGORIES.map((c) => (
                              <SelectItem key={c} value={c}>
                                {c}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        <div
                          className={
                            isCreditTx(tx.trans_type)
                              ? "text-sage"
                              : "text-foreground"
                          }
                        >
                          {isCreditTx(tx.trans_type) ? "+" : ""}
                          {tx.original_currency && tx.fx_source === "estimated"
                            ? "≈ "
                            : ""}
                          ¥{Math.abs(tx.amount).toFixed(2)}
                        </div>
                        {tx.original_currency && tx.original_amount != null && (
                          <div className="font-mono text-[11px] font-normal text-muted-foreground">
                            {tx.original_currency} {tx.original_amount.toFixed(2)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                className="rounded-full"
                                onClick={() => openEditDialog(tx)}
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
                                onClick={() => setDeletingTx(tx)}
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
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {total > pageSize && (
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="shrink-0 tabular-nums">
                第 {page} / {totalPages} 页
              </span>
              <Pagination className="mx-0 w-auto">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      aria-disabled={page <= 1}
                      tabIndex={page <= 1 ? -1 : undefined}
                      className={`h-9 sm:h-8 ${
                        page <= 1 ? "pointer-events-none opacity-50" : ""
                      }`}
                      onClick={(e) => {
                        e.preventDefault();
                        if (page > 1) setPage((p) => p - 1);
                      }}
                    />
                  </PaginationItem>
                  {getPageNumbers(page, totalPages).map((item, idx) =>
                    item === "ellipsis" ? (
                      <PaginationItem
                        key={`ellipsis-${idx}`}
                        className="hidden sm:list-item"
                      >
                        <PaginationEllipsis />
                      </PaginationItem>
                    ) : (
                      <PaginationItem
                        key={item}
                        className="hidden sm:list-item"
                      >
                        <PaginationLink
                          href="#"
                          size="icon-sm"
                          isActive={item === page}
                          onClick={(e) => {
                            e.preventDefault();
                            setPage(item);
                          }}
                        >
                          {item}
                        </PaginationLink>
                      </PaginationItem>
                    )
                  )}
                  <PaginationItem>
                    <PaginationNext
                      href="#"
                      aria-disabled={page >= totalPages}
                      tabIndex={page >= totalPages ? -1 : undefined}
                      className={`h-9 sm:h-8 ${
                        page >= totalPages ? "pointer-events-none opacity-50" : ""
                      }`}
                      onClick={(e) => {
                        e.preventDefault();
                        if (page < totalPages) setPage((p) => p + 1);
                      }}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </CardContent>
      </Card>
      </Collapsible>

      {/* Edit Dialog (Bottom Sheet on mobile) */}
      <Dialog
        open={Boolean(editingTx)}
        onOpenChange={(open) => !open && setEditingTx(null)}
      >
        <DialogContent className="rounded-2xl border-border bg-card max-sm:top-auto max-sm:right-0 max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-3xl max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div
            aria-hidden="true"
            className="mx-auto -mt-2 mb-1 h-1 w-10 rounded-full bg-border sm:hidden"
          />
          <DialogHeader className="text-left">
            <DialogTitle className="font-serif text-lg font-medium">
              编辑交易明细
            </DialogTitle>
            <DialogDescription className="sr-only">
              编辑交易明细
            </DialogDescription>
          </DialogHeader>
          {editingTx && (
            <div className="space-y-1 rounded-xl border border-border/70 bg-secondary/45 px-3.5 py-2.5 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-muted-foreground tabular-nums">
                  {BANK_SHORT_LABELS[editingTx.bank] ?? "招行"} ·{" "}
                  {editingTx.trans_date} {editingTx.trans_time ?? ""}
                  {editingTx.card_last4 ? ` · 尾号${editingTx.card_last4}` : ""}
                </span>
                <div className="text-right">
                  <span
                    className={`font-serif text-base font-medium tabular-nums ${
                      isCreditTx(editingTx.trans_type)
                        ? "text-sage"
                        : "text-foreground"
                    }`}
                  >
                    {isCreditTx(editingTx.trans_type) ? "+" : "-"}¥
                    {Math.abs(editingTx.amount).toFixed(2)}
                  </span>
                  {editingTx.original_currency &&
                    editingTx.original_amount != null && (
                      <div className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {editingTx.original_currency}{" "}
                        {editingTx.original_amount.toFixed(2)}
                      </div>
                    )}
                </div>
              </div>
              <div className="truncate text-muted-foreground">
                {editingTx.channel || "直接消费"}
                {editingTx.raw_description
                  ? ` · ${editingTx.raw_description}`
                  : ""}
              </div>
            </div>
          )}
          <div className="space-y-4 py-1 sm:py-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-merchant">商户名称</Label>
              <Input
                id="edit-merchant"
                value={editMerchant}
                onChange={(e) => setEditMerchant(e.target.value)}
                className="text-base sm:text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label>消费分类</Label>
              <Select value={editCategory} onValueChange={setEditCategory}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BILL_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {editingTx?.original_currency && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="edit-cny-amount">实付人民币金额（元）</Label>
                  <span className="text-[11px] text-muted-foreground">
                    {FX_SOURCE_LABELS[editingTx.fx_source ?? "estimated"] ??
                      "参考汇率估算"}
                    {editingTx.exchange_rate
                      ? ` · 1 ${editingTx.original_currency} ≈ ¥${editingTx.exchange_rate.toFixed(4)}`
                      : ""}
                  </span>
                </div>
                <Input
                  id="edit-cny-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  inputMode="decimal"
                  value={editCnyAmount}
                  onChange={(e) => setEditCnyAmount(e.target.value)}
                  className="font-mono text-base sm:text-sm"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="edit-note">个人备注</Label>
              <Input
                id="edit-note"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="例如：公司报销 / 朋友聚餐AA"
                className="text-base sm:text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            {editingTx && (
              <Button
                type="button"
                variant="outline"
                className="rounded-full border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive sm:hidden"
                onClick={() => {
                  const target = editingTx;
                  setEditingTx(null);
                  setDeletingTx(target);
                }}
              >
                <Trash2 className="size-3.5" />
                删除此记录
              </Button>
            )}
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setEditingTx(null)}
            >
              取消
            </Button>
            <Button
              className="rounded-full"
              onClick={handleSaveEdit}
              disabled={saving}
            >
              {saving ? (
                <>
                  <Spinner className="size-3.5" />
                  保存中...
                </>
              ) : (
                "保存修改"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm AlertDialog */}
      <AlertDialog
        open={Boolean(deletingTx)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeletingTx(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除这条消费记录？</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingTx
                ? `即将删除「${deletingTx.merchant}」（¥${deletingTx.amount.toFixed(2)}，${deletingTx.trans_date}），删除后无法恢复。`
                : "删除后无法恢复。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
            >
              {deleting ? (
                <>
                  <Spinner className="size-3.5" />
                  删除中...
                </>
              ) : (
                "确认删除"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
