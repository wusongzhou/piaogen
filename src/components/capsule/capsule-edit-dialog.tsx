"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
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
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { parseChinaTimestamp, toChinaDateTimeLocal } from "@/lib/time";
import type { FlashCapsuleRecord, FlashCapsuleSummary } from "@/lib/types";

interface CapsuleEditDialogProps {
  open: boolean;
  record: FlashCapsuleRecord | null;
  historicalTags: string[];
  onClose: () => void;
  onSaved: (data: {
    summary?: FlashCapsuleSummary;
    records?: FlashCapsuleRecord[];
  }) => void;
}

function CapsuleEditForm({
  record,
  historicalTags,
  onClose,
  onSaved,
}: {
  record: FlashCapsuleRecord;
  historicalTags: string[];
  onClose: () => void;
  onSaved: (data: {
    summary?: FlashCapsuleSummary;
    records?: FlashCapsuleRecord[];
  }) => void;
}) {
  const [editTitle, setEditTitle] = useState(record.title);
  const [editTag, setEditTag] = useState(record.tag ?? "");
  const [editStart, setEditStart] = useState(() =>
    toChinaDateTimeLocal(record.started_at)
  );
  const [editEnd, setEditEnd] = useState(() =>
    record.ended_at ? toChinaDateTimeLocal(record.ended_at) : ""
  );
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      toast.error("事项内容不能为空");
      return;
    }

    const startIso = parseChinaTimestamp(editStart);
    if (!startIso) {
      toast.error("开始时间格式有误");
      return;
    }

    let endIso: string | null = null;
    if (editEnd.trim()) {
      const parsedEnd = parseChinaTimestamp(editEnd);
      if (!parsedEnd) {
        toast.error("结束时间格式有误");
        return;
      }
      if (Date.parse(parsedEnd) < Date.parse(startIso)) {
        toast.error("结束时间不能早于开始时间");
        return;
      }
      endIso = parsedEnd;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/capsules/${record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: cleanTitle,
          tag: editTag.trim() || null,
          startedAt: editStart,
          endedAt: endIso ? editEnd : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "更新胶囊失败");
        return;
      }
      onSaved(data);
      onClose();
      toast.success("已更新胶囊记录");
    } catch {
      toast.error("网络请求失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="edit-capsule-title" className="text-xs">
          事项
        </Label>
        <Input
          id="edit-capsule-title"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          className="h-9 rounded-xl text-base sm:text-sm"
          maxLength={80}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="edit-capsule-tag" className="text-xs">
          标签（可选）
        </Label>
        <Input
          id="edit-capsule-tag"
          value={editTag}
          onChange={(e) => setEditTag(e.target.value)}
          placeholder="留空则无标签"
          className="h-9 rounded-xl text-base sm:text-sm"
          maxLength={24}
        />
        {historicalTags.length > 0 && (
          <ToggleGroup
            type="single"
            spacing={1}
            value={
              historicalTags.includes(editTag.trim()) ? editTag.trim() : ""
            }
            onValueChange={(v) => setEditTag(v)}
            className="flex flex-wrap justify-start"
          >
            {historicalTags.map((item) => (
              <ToggleGroupItem
                key={item}
                value={item}
                variant="outline"
                size="xs"
                className="h-6 rounded-full px-2.5 text-[11px] data-[state=on]:border-brand/50 data-[state=on]:bg-brand-soft data-[state=on]:text-brand-deep"
              >
                {item}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </div>

      <div className="space-y-3">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="edit-capsule-start" className="text-xs">
            开始时间
          </Label>
          <Input
            id="edit-capsule-start"
            type="datetime-local"
            value={editStart}
            onChange={(e) => setEditStart(e.target.value)}
            className="h-9 min-w-0 max-w-full rounded-xl text-base tabular-nums sm:text-xs"
            required
          />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="edit-capsule-end" className="text-xs">
            结束时间
          </Label>
          <Input
            id="edit-capsule-end"
            type="datetime-local"
            value={editEnd}
            onChange={(e) => setEditEnd(e.target.value)}
            className="h-9 min-w-0 max-w-full rounded-xl text-base tabular-nums sm:text-xs"
          />
        </div>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={onClose}
        >
          取消
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? (
            <>
              <Spinner className="size-3.5" />
              保存中...
            </>
          ) : (
            <>
              <Check className="size-3.5" />
              保存修改
            </>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CapsuleEditDialog({
  open,
  record,
  historicalTags,
  onClose,
  onSaved,
}: CapsuleEditDialogProps) {
  return (
    <Dialog
      open={open && Boolean(record)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="rounded-2xl border-border bg-card max-sm:top-auto max-sm:right-0 max-sm:bottom-0 max-sm:left-0 max-sm:max-h-[85dvh] max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:overflow-y-auto max-sm:rounded-t-3xl max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-w-md">
        <div
          aria-hidden="true"
          className="mx-auto -mt-2 mb-1 h-1 w-10 rounded-full bg-border sm:hidden"
        />
        <DialogHeader className="text-left">
          <DialogTitle className="font-serif font-medium">
            编辑胶囊记录
          </DialogTitle>
          <DialogDescription className="sr-only">
            编辑胶囊记录
          </DialogDescription>
        </DialogHeader>
        {record && (
          <CapsuleEditForm
            key={record.id}
            record={record}
            historicalTags={historicalTags}
            onClose={onClose}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
