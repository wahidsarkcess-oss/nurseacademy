import "server-only";

/**
 * AI tutor settings, read on the server only. The key is never sent to the browser.
 *
 *   AI_PROVIDER   anthropic (leave empty to turn the AI tutor off)
 *   AI_API_KEY    the provider's secret key
 *   AI_MODEL      optional; defaults to claude-opus-5-5 for anthropic
 *   AI_BASE_URL   optional; a different API address (for a gateway)
 *   AI_EFFORT     optional; low | medium | high (default medium)
 */
export type AiConfig = {
  provider: "anthropic";
  apiKey: string;
  model: string;
  baseUrl?: string;
  effort: "low" | "medium" | "high";
};

const DEFAULT_MODELS = { anthropic: "claude-opus-5-5" } as const;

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
  };
}

export function aiConfigured(): boolean {
  return aiConfig() !== null;
}
