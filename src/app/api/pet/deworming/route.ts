import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readJsonBody } from "@/lib/api/params";
import {
  createPetDewormingLog,
  getPetDewormingSummary,
  listPetDewormingLogs,
} from "@/lib/db";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  dewormType: z.enum(["both", "external", "internal"]),
  brand: z.string().trim().max(60, "药品名称最多 60 字").optional().nullable(),
  dewormDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "驱虫日期格式须为 YYYY-MM-DD"),
  cycleDays: z.number().int("周期须为整数").min(7, "周期最少 7 天").max(365, "周期最多 365 天"),
  weightKg: z
    .number()
    .min(0.5, "体重需大于 0.5 kg")
    .max(30, "体重需小于 30 kg")
    .optional()
    .nullable(),
  note: z.string().trim().max(200, "备注最多 200 字").optional().nullable(),
});

export async function GET() {
  try {
    return NextResponse.json({
      summary: getPetDewormingSummary(),
      records: listPetDewormingLogs(50),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "读取驱虫记录失败" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const bodyRes = await readJsonBody(req);
    if (!bodyRes.ok) return bodyRes.response;
    const parsed = createSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "参数格式有误";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const record = createPetDewormingLog({
      petName: "妞妞",
      dewormType: parsed.data.dewormType,
      brand: parsed.data.brand ?? null,
      dewormDate: parsed.data.dewormDate,
      cycleDays: parsed.data.cycleDays,
      weightKg: parsed.data.weightKg ?? null,
      note: parsed.data.note ?? null,
    });

    return NextResponse.json(
      {
        ok: true,
        record,
        summary: getPetDewormingSummary(),
        records: listPetDewormingLogs(50),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "保存驱虫记录失败" },
      { status: 500 }
    );
  }
}
