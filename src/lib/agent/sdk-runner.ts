import type { Options } from "@tencent-ai/agent-sdk";
import type { AiUsageStats } from "@/lib/types";

type McpServerEntry = Exclude<Options["mcpServers"], string | undefined>[string];

export function buildAgentQueryOptions(params: {
  model?: string;
  mcpServerName: string;
  mcpServer: McpServerEntry;
  allowedTools: string[];
  maxTurns: number;
}): Options {
  const configuredModel = params.model?.trim();
  return {
    cwd: process.cwd(),
    ...(configuredModel ? { model: configuredModel } : {}),
    mcpServers: {
      [params.mcpServerName]: params.mcpServer,
    },
    tools: [],
    allowedTools: params.allowedTools,
    permissionMode: "bypassPermissions",
    allowDangerouslySkipPermissions: true,
    settingSources: [],
    persistSession: false,
    maxTurns: params.maxTurns,
  };
}

export function extractAiUsageStats(
  msg: {
    usage?: {
      input_tokens?: number | null;
      output_tokens?: number | null;
      cache_read_input_tokens?: number | null;
      cache_creation_input_tokens?: number | null;
    };
    total_cost_usd?: number | null;
    duration_ms?: number | null;
    num_turns?: number | null;
  },
  resolvedModel: string | null
): AiUsageStats {
  return {
    model: resolvedModel,
    inputTokens: msg.usage?.input_tokens ?? 0,
    outputTokens: msg.usage?.output_tokens ?? 0,
    cacheReadTokens: msg.usage?.cache_read_input_tokens ?? 0,
    cacheCreationTokens: msg.usage?.cache_creation_input_tokens ?? 0,
    costUsd: msg.total_cost_usd ?? 0,
    durationMs: msg.duration_ms ?? 0,
    numTurns: msg.num_turns ?? 0,
  };
}
