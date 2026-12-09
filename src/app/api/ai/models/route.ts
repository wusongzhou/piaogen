import { NextRequest, NextResponse } from "next/server";
import { fetchAvailableCodebuddyModels } from "@/lib/agent/models-service";
import { hasCodebuddyAuth } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!hasCodebuddyAuth()) {
    return NextResponse.json(
      {
        ok: false,
        defaultModel: null,
        models: [],
        error: "未检测到 CODEBUDDY_API_KEY 或本地 CodeBuddy 登录凭证",
      },
      { status: 400 }
    );
  }

  try {
    const refresh = req.nextUrl.searchParams.get("refresh") === "1";
    const result = await fetchAvailableCodebuddyModels(refresh);
    return NextResponse.json({
      ok: true,
      defaultModel: result.defaultModel,
      models: result.models,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        defaultModel: null,
        models: [],
        error:
          err instanceof Error ? err.message : "查询 CodeBuddy 可用模型失败",
      },
      { status: 500 }
    );
  }
}
