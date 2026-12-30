import { NextRequest, NextResponse } from "next/server";
import { readJsonBody } from "@/lib/api/params";
import { createSseResponse } from "@/lib/api/sse";
import {
  streamBillAssistantReply,
  type ChatTurnMessage,
} from "@/lib/agent/chat-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const parsed = await readJsonBody<{
    question?: string;
    history?: ChatTurnMessage[];
  }>(req);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const question = (body.question ?? "").trim();
  if (!question) {
    return NextResponse.json({ error: "请输入提问内容" }, { status: 400 });
  }

  return createSseResponse(async (send) => {
    try {
      const result = await streamBillAssistantReply({
        question,
        history: body.history ?? [],
        onTool: (tool) => {
          send({ type: "tool_use", tool });
        },
        onText: (text) => {
          send({ type: "text", text });
        },
      });
      send({ type: "done", text: result.answer, usage: result.usage });
    } catch (err) {
      send({
        type: "error",
        message: err instanceof Error ? err.message : "AI 账单助手请求失败",
      });
    }
  });
}
