import "server-only";
import { isDemoMode } from "@/server/env";
import { createPaystackProvider } from "./paystack";
import type { PaymentProvider } from "./types";

function read(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

/** Webhook signing secrets; two may be listed (comma separated) while one is being replaced. */
export function paystackSigningSecrets(): string[] {
  return (read("PAYSTACK_WEBHOOK_SECRET") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function paystackSecretKey(): string | null {
  return read("PAYSTACK_SECRET_KEY") ?? null;
}

/**
 * The configured payment provider, or null. Payments are never offered in demo
 * mode: demo mode has its own clearly labelled demo plans instead.
 */
export function paymentProvider(): PaymentProvider | null {
  if (isDemoMode()) return null;
  const name = read("PAYMENT_PROVIDER")?.toLowerCase();
  if (name === "paystack") {
    const secretKey = paystackSecretKey();
    if (!secretKey) return null;
    return createPaystackProvider({ secretKey, baseUrl: read("PAYSTACK_BASE_URL") });
  }
  return null;
}

/**
 * Text shown on the Plans page when online payments are not set up, telling
 * people how to pay another way (for example by mobile money) so that an
 * administrator can then give them the plan by hand. Plain text, at most 500
 * characters. Null when not set.
 */
export function manualPaymentInstructions(): string | null {
  const text = read("MANUAL_PAYMENT_INSTRUCTIONS");
  return text ? text.slice(0, 500) : null;
}
