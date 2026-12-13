/**
 * Provider-independent types for the AI tutor. The tutor service talks only
 * to `TutorProvider`, so another provider can be added in src/server/ai/
 * without touching the rest of the app.
 */
export const TUTOR_MODES = ["simple", "academic", "exam", "clinical", "revision"] as const;
export type TutorMode = (typeof TUTOR_MODES)[number];

export const TUTOR_MODE_LABELS: Record<TutorMode, { label: string; description: string }> = {
  simple: { label: "Simple explanation", description: "Plain words, everyday examples, short answers" },
  academic: { label: "Detailed academic", description: "Full explanations with physiology and rationale" },
  exam: { label: "Examination preparation", description: "Exam-style focus, key facts, traps and practice questions" },
  clinical: { label: "Clinical application", description: "How it applies at the bedside, with nursing actions" },
  revision: { label: "Quick revision", description: "Bullet summaries and memory aids" },
};

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type TutorReply = {
  text: string;
  /** The model that actually answered (a fallback model can answer instead). */
  model: string;
  /** True when the reply was cut off at the length limit. */
  truncated: boolean;
};

export interface TutorProvider {
  readonly name: string;
  readonly model: string;
  reply(input: { system: string; messages: ChatTurn[] }): Promise<TutorReply>;
}

export type AiErrorCode = "not_configured" | "busy" | "refused" | "unavailable" | "rejected" | "timeout" | "empty";

/** Every failure becomes one of these. Nothing is stored for a failed request. */
export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}

export const AI_ERROR_MESSAGES: Record<AiErrorCode, string> = {
  not_configured: "No AI service is connected yet, so your question was not sent. The conversations below are labelled samples.",
  busy: "The AI service is busy right now. Please try again in a minute.",
  refused: "The AI service declined to answer this question. Try rewording it as a study question.",
  unavailable: "The AI service could not be reached. Please try again shortly.",
  rejected: "The AI service rejected the request. An administrator should check the AI settings.",
  timeout: "The AI service took too long to answer. Please try again.",
  empty: "The AI service returned an empty answer. Please try again.",
};
