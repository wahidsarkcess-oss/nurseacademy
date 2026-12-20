import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { AiConfig } from "./config";
import { AiError, type ChatTurn, type TutorProvider, type TutorReply } from "./types";

/** Models that take server-side refusal fallbacks (Claude Haiku 5.5 does not). */
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1"]);
/** Models that take the effort setting. */
const EFFORT_MODELS = new Set([...FALLBACK_MODELS, "claude-haiku-5-5"]);

export class AnthropicTutorProvider implements TutorProvider {
  readonly name = "anthropic";
  readonly model: string;
  private readonly client: Anthropic;

  constructor(private readonly config: AiConfig) {
    this.model = config.model;
    this.client = new Anthropic({
      apiKey: config.apiKey,
      baseURL: config.baseUrl,
      timeout: 90_000,
      maxRetries: 1,
    });
  }

  async reply({ system, messages }: { system: string; messages: ChatTurn[] }): Promise<TutorReply> {
    const effort = EFFORT_MODELS.has(this.model);
    const fallback = FALLBACK_MODELS.has(this.model);
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await this.client.beta.messages.create({
        model: this.model,
        max_tokens: 8000,
        system,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        ...(effort ? { output_config: { effort: this.config.effort } } : {}),
        ...(fallback
          ? {
              // If the model declines for a policy reason, the API retries on a suitable model.
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default" as const,
            }
          : {}),
      });
    } catch (error) {
      throw toAiError(error);
    }

    if (response.stop_reason === "refusal") throw new AiError("refused", "The AI service declined to answer.");
    const text = response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("")
      .trim();
    if (!text) throw new AiError("empty", "The AI service returned no text.");
    return { text, model: response.model, truncated: response.stop_reason === "max_tokens" };
  }
}

function toAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof Anthropic.APIConnectionTimeoutError) return new AiError("timeout", "Timed out");
  if (error instanceof Anthropic.APIConnectionError) return new AiError("unavailable", "Connection failed");
  if (error instanceof Anthropic.RateLimitError) return new AiError("busy", "Rate limited");
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AiError("rejected", "The API key was not accepted");
  }
  if (error instanceof Anthropic.BadRequestError || error instanceof Anthropic.NotFoundError) {
    return new AiError("rejected", "The request or model was not accepted");
  }
  if (error instanceof Anthropic.APIError) {
    return error.status === 529 || (error.status ?? 0) >= 500 ? new AiError("busy", "Service overloaded") : new AiError("unavailable", "API error");
  }
  return new AiError("unavailable", "Unexpected error");
}
