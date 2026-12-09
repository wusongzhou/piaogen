import { unstable_v2_createSession } from "@tencent-ai/agent-sdk";
import { ensureCodebuddyChinaEnv } from "@/lib/env";
import type { CodebuddyModelOption } from "@/lib/types";

interface CachedModels {
  defaultModel: string | null;
  models: CodebuddyModelOption[];
  fetchedAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
let cachedResult: CachedModels | null = null;

/**
 * Queries CodeBuddy Code CLI via V2 session control protocol (no LLM tokens spent)
 * to discover the SDK default model and all currently supported models.
 */
export async function fetchAvailableCodebuddyModels(
  forceRefresh = false
): Promise<{
  defaultModel: string | null;
  models: CodebuddyModelOption[];
}> {
  if (
    !forceRefresh &&
    cachedResult &&
    Date.now() - cachedResult.fetchedAt < CACHE_TTL_MS
  ) {
    return {
      defaultModel: cachedResult.defaultModel,
      models: cachedResult.models,
    };
  }

  ensureCodebuddyChinaEnv();

  const session = unstable_v2_createSession({
    cwd: process.cwd(),
    tools: [],
    settingSources: [],
    persistSession: false,
  });

  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error("查询 CodeBuddy 可用模型超时，请稍后重试"));
      }, 20000);
    });

    const rawModels = await Promise.race([
      session.getAvailableModels(),
      timeoutPromise,
    ]);
    const defaultModel = session.getModel() ?? null;
    const models: CodebuddyModelOption[] = Array.isArray(rawModels)
      ? rawModels
          .filter((m) => m && typeof m.modelId === "string")
          .map((m) => ({
            id: m.modelId,
            name: m.name || m.modelId,
            description: m.description || undefined,
          }))
      : [];

    cachedResult = {
      defaultModel,
      models,
      fetchedAt: Date.now(),
    };

    return { defaultModel, models };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    session.close();
  }
}
