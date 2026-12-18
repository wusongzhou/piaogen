import { NextRequest, NextResponse } from "next/server";
import { listAllFilteredTransactions } from "@/lib/db";
import { nowChinaDate } from "@/lib/time";
import { BANK_SHORT_LABELS, type BankCode } from "@/lib/types";

export const dynamic = "force-dynamic";

function csvCell(val: string | number | null | undefined): string {
  const s = val == null ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const FX_SOURCE_LABELS: Record<string, string> = {
  bank_settled: "银行实结",
  estimated: "参考汇率估算",
  manual: "手动校准",
};

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const bankParam = sp.get("bank");
    const bank: BankCode | "all" =
      bankParam === "cmb" || bankParam === "abc" ? bankParam : "all";
    const rows = listAllFilteredTransactions({
      startDate: sp.get("startDate"),
      endDate: sp.get("endDate"),
      bank,
      category: sp.get("category"),
      channel: sp.get("channel"),
      cardLast4: sp.get("cardLast4"),
      keyword: sp.get("keyword"),
      sortBy: sp.get("sortBy") === "amount" ? "amount" : "trans_date",
      sortDir: sp.get("sortDir") === "asc" ? "asc" : "desc",
    });

    const header = [
      "银行",
      "交易日期",
      "交易时间",
      "折算币种",
      "折算金额",
      "原币种",
      "原币金额",
      "折算汇率",
      "汇率来源",
      "交易类型",
      "卡尾号",
      "支付渠道",
      "商户名称",
      "消费分类",
      "原始描述",
      "备注",
    ];

    const lines = [
      header.map(csvCell).join(","),
      ...rows.map((r) =>
        [
          BANK_SHORT_LABELS[r.bank] ?? r.bank,
          r.trans_date,
          r.trans_time ?? "",
          r.currency,
          r.amount.toFixed(2),
          r.original_currency ?? "",
          r.original_amount != null ? r.original_amount.toFixed(2) : "",
          r.exchange_rate != null ? r.exchange_rate.toFixed(4) : "",
          r.fx_source ? FX_SOURCE_LABELS[r.fx_source] ?? r.fx_source : "",
          r.trans_type,
          r.card_last4 ?? "",
          r.channel ?? "",
          r.merchant,
          r.category,
          r.raw_description ?? "",
          r.note ?? "",
        ]
          .map(csvCell)
          .join(",")
      ),
    ];

    const csvContent = "\uFEFF" + lines.join("\r\n");
    const filename = `piaogen-bills-${nowChinaDate()}.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "导出 CSV 失败" },
      { status: 500 }
    );
  }
}
