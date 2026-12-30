/**
 * Consumes a `text/event-stream` fetch response, parsing each `data: <json>` SSE frame
 * separated by `\n\n` and invoking `onEvent`. Malformed JSON frames are ignored.
 */
export async function consumeSseStream<T>(
  res: Response,
  onEvent: (event: T) => void | Promise<void>
): Promise<void> {
  if (!res.body) {
    throw new Error("未收到流式响应");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processFrame = async (frame: string) => {
    const line = frame.split("\n").find((l) => l.startsWith("data: "));
    if (!line) return;
    let parsed: T;
    try {
      parsed = JSON.parse(line.slice(6)) as T;
    } catch {
      return;
    }
    await onEvent(parsed);
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      await processFrame(frame);
    }
  }

  if (buffer.trim()) {
    await processFrame(buffer);
  }
}
