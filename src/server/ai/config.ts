import "server-only";

/**
 * AI tutor settings, read on the server only. The key is never sent to the browser.
 *
 *   AI_PROVIDER   anthropic (leave empty to turn the AI tutor off)
 *   AI_API_KEY    the provider's secret key
 *   AI_MODEL      optional; defaults to claude-haiku-5-5 (the lowest-cost current model)
 *   AI_BASE_URL   optional; a different API address (for a gateway)
 *   AI_EFFORT     optional; low | medium | high (default medium)
 *   AI_DAILY_LIMIT optional; most answers the whole app gives per day (default 200, 0 pauses)
 */
export type AiConfig = {
  provider: "anthropic";
  apiKey: string;
  model: string;
  baseUrl?: string;
  effort: "low" | "medium" | "high";
  /** Most answers the whole app gives in one day, across every account. */
  dailyLimit: number;
};

// Every answer is billed to the key's owner, so the default is the lowest-cost current model.
const DEFAULT_MODELS = { anthropic: "claude-haiku-5-5" } as const;
export const DEFAULT_DAILY_LIMIT = 200;
const MAX_DAILY_LIMIT = 100_000;

/** Reads AI_DAILY_LIMIT: a whole number from 0 up, otherwise the default. */
export function readDailyLimit(raw: string | undefined): number {
  if (raw === undefined || !/^\d+$/.test(raw)) return DEFAULT_DAILY_LIMIT;
  return Math.min(Number(raw), MAX_DAILY_LIMIT);
}

function read(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/** Returns null when the AI tutor is not set up; the tutor then shows labelled samples only. */
export function aiConfig(): AiConfig | null {
  const provider = read("AI_PROVIDER")?.toLowerCase();
  const apiKey = read("AI_API_KEY");
  if (provider !== "anthropic" || !apiKey) return null;
  const effort = read("AI_EFFORT");
  return {
    provider,
    apiKey,
    model: read("AI_MODEL") ?? DEFAULT_MODELS[provider],
    baseUrl: read("AI_BASE_URL"),
    effort: effort === "low" || effort === "high" ? effort : "medium",
    dailyLimit: readDailyLimit(read("AI_DAILY_LIMIT")),
  };
}

export function aiConfigured(): boolean {
  return aiConfig() !== null;
}
