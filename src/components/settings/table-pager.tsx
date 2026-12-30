"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const HISTORY_PAGE_SIZE = 8;

interface TablePagerProps {
  page: number;
  pageSize: number;
  total: number;
  loading: boolean;
  onPageChange: (nextPage: number) => void;
}

export function TablePager({
  page,
  pageSize,
  total,
  loading,
  onPageChange,
}: TablePagerProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;

  return (
    <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
      <span className="tabular-nums">
        共 {total} 条 · 第 {page} / {totalPages} 页
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="h-7 rounded-full px-2.5"
          disabled={loading || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-3.5" />
          上一页
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="h-7 rounded-full px-2.5"
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          下一页
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
