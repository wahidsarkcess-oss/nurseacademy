import "server-only";
import { AnthropicTutorProvider } from "./anthropic";
import { aiConfig } from "./config";
import type { TutorProvider } from "./types";

let override: TutorProvider | null | undefined;

/** The configured provider, or null when the AI tutor is not set up. */
export function tutorProvider(): TutorProvider | null {
  if (override !== undefined) return override;
  const config = aiConfig();
  if (!config) return null;
  switch (config.provider) {
    case "anthropic":
      return new AnthropicTutorProvider(config);
  }
}

/** Tests only: replace the provider. Pass undefined to go back to the configured one. */
export function setTutorProviderForTests(provider: TutorProvider | null | undefined) {
  override = provider;
}
