/**
 * Payment providers plug in behind this interface, so Paystack can be joined
 * by Hubtel or another gateway without changing the rest of the app.
 *
 * A provider never decides on its own that someone has paid. The billing
 * service asks the provider's API about a reference it created itself, checks
 * the amount and currency against its own record, and only then activates a plan.
 */
export type CheckoutRequest = {
  reference: string;
  email: string;
  amountMinor: number;
  currency: string;
  callbackUrl: string;
  metadata: Record<string, string>;
};

export type ProviderTransaction = {
  reference: string;
  /** success: money taken. failed: declined or abandoned. pending: not finished yet. */
  status: "success" | "failed" | "pending";
  amountMinor: number;
  currency: string;
  paidAt: string | null;
  /** A few non-sensitive fields worth keeping with the payment record. Never card details. */
  summary: Record<string, string | number | null>;
};

export interface PaymentProvider {
  id: string;
  label: string;
  startCheckout(request: CheckoutRequest): Promise<{ redirectUrl: string }>;
  verify(reference: string): Promise<ProviderTransaction>;
}

export class PaymentError extends Error {
  constructor(
    public code: "not_configured" | "provider" | "invalid" | "not_found" | "forbidden",
    message: string,
  ) {
    super(message);
    this.name = "PaymentError";
  }
}
