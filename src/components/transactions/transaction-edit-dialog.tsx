"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { TxAmount } from "@/components/shared/tx-amount";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { FX_SOURCE_LABELS, roundMoney } from "@/lib/billing";
import {
  BANK_SHORT_LABELS,
  BILL_CATEGORIES,
  type TransactionRecord,
} from "@/lib/types";

interface TransactionEditDialogProps {
  tx: TransactionRecord | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
  onRequestDelete: (tx: TransactionRecord) => void;
}

function TransactionEditForm({
  tx,
  onClose,
  onSaved,
  onRequestDelete,
}: {
  tx: TransactionRecord;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
  onRequestDelete: (tx: TransactionRecord) => void;
}) {
  const [editMerchant, setEditMerchant] = useState(tx.merchant);
  const [editCategory, setEditCategory] = useState(tx.category);
  const [editNote, setEditNote] = useState(tx.note ?? "");
  const [editCnyAmount, setEditCnyAmount] = useState(
    Math.abs(tx.amount).toFixed(2)
  );
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    const payload: {
      merchant: string;
      category: string;
      note: string | null;
      amount?: number;
    } = {
      merchant: editMerchant.trim() || tx.merchant,
      category: editCategory,
      note: editNote.trim() || null,
    };

    if (tx.original_currency) {
      const parsedAmount = Number(editCnyAmount);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        toast.error("请输入大于 0 的有效实付人民币金额");
        return;
      }
      if (Math.abs(parsedAmount - Math.abs(tx.amount)) >= 0.005) {
        payload.amount = roundMoney(parsedAmount);
      }
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/transactions/${tx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || "保存交易修改失败，请重试");
        return;
      }
      onClose();
      toast.success("交易明细已更新");
      await onSaved();
    } catch {
      toast.error("保存请求失败，请检查网络连接");
    } finally {
      setSaving(false);
    }
  }

  const categoryOptions = BILL_CATEGORIES.includes(
    editCategory as (typeof BILL_CATEGORIES)[number]
  )
    ? [...BILL_CATEGORIES]
    : editCategory
      ? [...BILL_CATEGORIES, editCategory]
      : [...BILL_CATEGORIES];

  return (
    <>
      <div className="space-y-1 rounded-xl border border-border/70 bg-secondary/45 px-3.5 py-2.5 text-xs">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-muted-foreground tabular-nums">
            {BANK_SHORT_LABELS[tx.bank] ?? "招行"} · {tx.trans_date}{" "}
            {tx.trans_time ?? ""}
            {tx.card_last4 ? ` · 尾号${tx.card_last4}` : ""}
          </span>
          <TxAmount
            tx={tx}
            showDebitSign
            amountClassName="font-serif text-base font-medium tabular-nums"
          />
        </div>
        <div className="truncate text-muted-foreground">
          {tx.channel || "直接消费"}
          {tx.raw_description ? ` · ${tx.raw_description}` : ""}
        </div>
      </div>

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
              {categoryOptions.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {tx.original_currency && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="edit-cny-amount">实付人民币金额（元）</Label>
              <span className="text-[11px] text-muted-foreground">
                {FX_SOURCE_LABELS[tx.fx_source ?? "estimated"] ?? "参考汇率估算"}
                {tx.exchange_rate
                  ? ` · 1 ${tx.original_currency} ≈ ¥${tx.exchange_rate.toFixed(4)}`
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
        <Button
          type="button"
          variant="outline"
          className="rounded-full border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive sm:hidden"
          onClick={() => {
            onClose();
            onRequestDelete(tx);
          }}
        >
          <Trash2 className="size-3.5" />
          删除此记录
        </Button>
        <Button variant="outline" className="rounded-full" onClick={onClose}>
          取消
        </Button>
        <Button
          className="rounded-full"
          onClick={() => void handleSave()}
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
    </>
  );
}

export function TransactionEditDialog({
  tx,
  onClose,
  onSaved,
  onRequestDelete,
}: TransactionEditDialogProps) {
  return (
    <Dialog open={Boolean(tx)} onOpenChange={(open) => !open && onClose()}>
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
        {tx && (
          <TransactionEditForm
            key={tx.id}
            tx={tx}
            onClose={onClose}
            onSaved={onSaved}
            onRequestDelete={onRequestDelete}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
