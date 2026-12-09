"use client";

import { useCallback, useEffect, useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import {
  Download,
  Pencil,
  Search,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  SlidersHorizontal,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { message } from "@/components/ui/message";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AnimatedNumber,
  SPRING_PILL,
  TypewriterText,
} from "@/components/motion-primitives";
import { PageHeader } from "@/components/page-header";
import { BILL_CATEGORIES, type TransactionRecord } from "@/lib/types";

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
  const [category, setCategory] = useState("all");
  const [channel, setChannel] = useState("all");
  const [cardLast4, setCardLast4] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sortBy, setSortBy] = useState<"trans_date" | "amount">("trans_date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [filterOptions, setFilterOptions] = useState<{
    categories: string[];
    channels: string[];
    cards: string[];
  }>({ categories: [], channels: [], cards: [] });

  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [editMerchant, setEditMerchant] = useState("");
  const [editCategory, setEditCategory] = useState("其他");
  const [editNote, setEditNote] = useState("");
  const [saving, setSaving] = useState(false);

  const buildQueryString = useCallback(
    (includePage = true) => {
      const params = new URLSearchParams();
      if (keyword.trim()) params.set("keyword", keyword.trim());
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
    [keyword, category, channel, cardLast4, startDate, endDate, sortBy, sortDir, page]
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
        message.error(data?.error || "更新分类失败，请稍后重试");
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === txId ? { ...item, category: newCategory } : item
        )
      );
      message.success("分类已更新");
      onDataMutated();
    } catch {
      message.error("更新分类请求失败，请检查网络连接");
    }
  }

  function openEditDialog(tx: TransactionRecord) {
    setEditingTx(tx);
    setEditMerchant(tx.merchant);
    setEditCategory(tx.category);
    setEditNote(tx.note ?? "");
  }

  async function handleSaveEdit() {
    if (!editingTx) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/transactions/${editingTx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchant: editMerchant.trim() || editingTx.merchant,
          category: editCategory,
          note: editNote.trim() || null,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        message.error(data?.error || "保存交易修改失败，请重试");
        return;
      }
      setEditingTx(null);
      message.success("交易明细已更新");
      await loadTransactions();
      onDataMutated();
    } catch {
      message.error("保存请求失败，请检查网络连接");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(txId: number) {
    try {
      const res = await fetch(`/api/transactions/${txId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        message.error(data?.error || "删除交易失败，请稍后重试");
        return;
      }
      message.success("交易记录已删除");
      await loadTransactions();
      onDataMutated();
    } catch {
      message.error("删除请求失败，请检查网络连接");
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
    (category !== "all" ? 1 : 0) +
    (channel !== "all" ? 1 : 0) +
    (cardLast4 !== "all" ? 1 : 0) +
    (startDate ? 1 : 0) +
    (endDate ? 1 : 0);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const exportUrl = `/api/transactions/export?${buildQueryString(false)}`;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="消费明细"
        title={<TypewriterText text="每一笔，都有迹可循" />}
      />
      <Card>
        <CardHeader className="px-4 pb-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <p className="text-xs text-muted-foreground sm:text-sm">
                共 <span className="font-medium text-foreground">{total}</span> 笔记录，合计{" "}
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
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="rounded-full md:hidden"
                onClick={() => setMobileFiltersOpen((v) => !v)}
              >
                <SlidersHorizontal className="size-3.5" />
                筛选
                {activeFilterCount > 0 && (
                  <Badge variant="secondary" className="ml-0.5 px-1.5 text-[10px]">
                    {activeFilterCount}
                  </Badge>
                )}
              </Button>
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <a href={exportUrl}>
                  <Download className="size-4" />
                  <span className="sm:hidden">导出</span>
                  <span className="hidden sm:inline">导出 CSV 表格</span>
                </a>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 px-4 sm:px-6">
          {/* Search & filters warm oat toolbar */}
          <div className="grid gap-3 rounded-xl border border-border/60 bg-secondary/45 p-3 md:grid-cols-6">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value);
                  setPage(1);
                }}
                placeholder="搜索商户名称、原始描述或备注..."
                className="pl-9"
              />
            </div>

            {/* Collapsible on mobile, always inline on md+ */}
            <div
              className={`${
                mobileFiltersOpen ? "grid" : "hidden"
              } grid-cols-2 gap-3 md:col-span-4 md:grid md:grid-cols-4`}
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

              <div className="space-y-1 md:space-y-0">
                <Label className="text-[11px] text-muted-foreground md:hidden">
                  开始日期
                </Label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                  aria-label="开始日期"
                />
              </div>

              <div className="space-y-1 md:space-y-0">
                <Label className="text-[11px] text-muted-foreground md:hidden">
                  结束日期
                </Label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                  aria-label="结束日期"
                />
              </div>
            </div>
          </div>

          {/* Mobile Sort & Card Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 md:hidden">
            <div className="flex items-center gap-1.5 text-xs">
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => toggleSort("trans_date")}
              >
                按时间{sortBy === "trans_date" ? (sortDir === "desc" ? "↓" : "↑") : ""}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => toggleSort("amount")}
              >
                按金额{sortBy === "amount" ? (sortDir === "desc" ? "↓" : "↑") : ""}
              </Button>
            </div>
            {activeFilterCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => {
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

          {filterOptions.cards.length > 1 && (
            <LayoutGroup id="card-filter">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 text-muted-foreground">按卡尾号筛选：</span>
                <button
                  type="button"
                  onClick={() => {
                    setCardLast4("all");
                    setPage(1);
                  }}
                  className={`relative h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors ${
                    cardLast4 === "all"
                      ? "text-primary-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  {cardLast4 === "all" && (
                    <motion.span
                      layoutId="card-filter-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full bg-primary"
                    />
                  )}
                  <span className="relative z-10">全部卡片</span>
                </button>
                {filterOptions.cards.map((c) => {
                  const active = cardLast4 === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setCardLast4(c);
                        setPage(1);
                      }}
                      className={`relative h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors ${
                        active
                          ? "text-primary-foreground"
                          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="card-filter-pill"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-full bg-primary"
                        />
                      )}
                      <span className="relative z-10">尾号 {c}</span>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          )}

          {/* Mobile Card List (< md) */}
          <div
            className={`divide-y divide-border/70 rounded-xl border border-border bg-card transition-opacity duration-150 md:hidden ${
              loading && items.length > 0 ? "opacity-65" : "opacity-100"
            }`}
          >
            {loading && items.length === 0 ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="space-y-2.5 p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-28" />
                    </div>
                    <Skeleton className="h-4 w-16" />
                  </div>
                  <div className="flex items-center gap-2 pt-0.5">
                    <Skeleton className="h-5 w-16 rounded-full" />
                    <Skeleton className="h-7 w-24 rounded-lg" />
                  </div>
                </div>
              ))
            ) : items.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                暂无符合条件的消费记录
              </div>
            ) : (
              items.map((tx) => (
                <div key={tx.id} className="space-y-2 p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">
                          {tx.merchant}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        {tx.trans_date} {tx.trans_time ?? ""}
                        {tx.card_last4 ? ` · 尾号${tx.card_last4}` : ""}
                      </p>
                    </div>
                    <div
                      className={`shrink-0 text-right text-sm font-medium tabular-nums ${
                        tx.trans_type.includes("退") ? "text-sage" : "text-foreground"
                      }`}
                    >
                      {tx.trans_type.includes("退") ? "+" : ""}¥{tx.amount.toFixed(2)}
                    </div>
                  </div>

                  {(tx.note || tx.raw_description) && (
                    <p className="truncate text-xs text-muted-foreground">
                      {tx.note ? `备注：${tx.note}` : tx.raw_description}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[11px]">
                        {tx.channel || "直接消费"}
                      </Badge>
                      <Select
                        value={tx.category}
                        onValueChange={(val) =>
                          handleQuickCategoryChange(tx.id, val)
                        }
                      >
                        <SelectTrigger size="sm" className="h-7 w-[108px] text-xs">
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
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        onClick={() => openEditDialog(tx)}
                        title="编辑商户与备注"
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        onClick={() => handleDelete(tx.id)}
                        title="删除记录"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))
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
                    <button
                      type="button"
                      onClick={() => toggleSort("trans_date")}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                    >
                      交易时间
                      <ArrowUpDown className="size-3.5" />
                    </button>
                  </TableHead>
                  <TableHead>商户 / 原始描述</TableHead>
                  <TableHead>支付渠道</TableHead>
                  <TableHead>卡尾号</TableHead>
                  <TableHead>消费分类</TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("amount")}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                    >
                      金额
                      <ArrowUpDown className="size-3.5" />
                    </button>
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
                    <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                      暂无符合条件的消费记录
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
                        <Badge variant="outline">
                          {tx.channel || "直接消费"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs tabular-nums text-muted-foreground">
                        {tx.card_last4 ? `尾号 ${tx.card_last4}` : "--"}
                      </TableCell>
                      <TableCell>
                        <Select
                          value={tx.category}
                          onValueChange={(val) =>
                            handleQuickCategoryChange(tx.id, val)
                          }
                        >
                          <SelectTrigger size="sm" className="h-7 w-[112px] text-xs">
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
                        <span
                          className={
                            tx.trans_type.includes("退")
                              ? "text-sage"
                              : "text-foreground"
                          }
                        >
                          {tx.trans_type.includes("退") ? "+" : ""}
                          {tx.currency} {tx.amount.toFixed(2)}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={() => openEditDialog(tx)}
                            title="编辑商户与备注"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-muted-foreground hover:text-destructive"
                            onClick={() => handleDelete(tx.id)}
                            title="删除记录"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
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
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                第 {page} / {totalPages} 页
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-4" />
                  上一页
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  下一页
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog
        open={Boolean(editingTx)}
        onOpenChange={(open) => !open && setEditingTx(null)}
      >
        <DialogContent className="rounded-2xl border-border bg-card">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg font-medium">
              编辑交易明细
            </DialogTitle>
            <DialogDescription className="sr-only">
              编辑交易明细
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-merchant">商户名称</Label>
              <Input
                id="edit-merchant"
                value={editMerchant}
                onChange={(e) => setEditMerchant(e.target.value)}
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
            <div className="space-y-1.5">
              <Label htmlFor="edit-note">个人备注</Label>
              <Input
                id="edit-note"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="例如：公司报销 / 朋友聚餐AA"
              />
            </div>
          </div>
          <DialogFooter>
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
              {saving ? "保存中..." : "保存修改"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
