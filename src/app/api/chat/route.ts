import { NextRequest, NextResponse } from "next/server";
import {
  streamBillAssistantReply,
  type ChatTurnMessage,
} from "@/lib/agent/chat-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: { question?: string; history?: ChatTurnMessage[] } = {};
  try {
    body = (await req.json()) as {
      question?: string;
      history?: ChatTurnMessage[];
    };
  } catch {
    return NextResponse.json({ error: "请求体格式无效" }, { status: 400 });
  }

  const question = (body.question ?? "").trim();
  if (!question) {
    return NextResponse.json({ error: "请输入提问内容" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          // ignore
        }
      };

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
      } finally {
        try {
          controller.close();
        } catch {
          // ignore
        }
      }
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
