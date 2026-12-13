import { NextResponse } from "next/server";
import { asSystem } from "@/server/db";
import { paymentProvider, paystackSecretKey, paystackSigningSecrets } from "@/server/payments/config";
import { verifyPaystackSignature } from "@/server/payments/paystack";
import { PaymentError } from "@/server/payments/types";
import { confirmPayment } from "@/server/services/billing";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 256 * 1024;

/**
 * Paystack calls this after a charge. The event is only a prompt: after
 * checking its signature, the server asks Paystack about the payment itself
 * (confirmPayment) and starts a plan only if the amount and currency match.
 */
export async function POST(request: Request) {
  const provider = paymentProvider();
  if (!provider || provider.id !== "paystack") {
    return NextResponse.json({ error: "Payments are not set up." }, { status: 404 });
  }
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY_BYTES) return NextResponse.json({ error: "Too large." }, { status: 413 });
  const rawBody = Buffer.from(await request.arrayBuffer());
  if (rawBody.length > MAX_BODY_BYTES) return NextResponse.json({ error: "Too large." }, { status: 413 });

  const signed = verifyPaystackSignature({
    rawBody,
    signatureHeader: request.headers.get("paystack-signature"),
    legacyHeader: request.headers.get("x-paystack-signature"),
    signingSecrets: paystackSigningSecrets(),
    secretKey: paystackSecretKey(),
  });
  if (!signed) return NextResponse.json({ error: "Signature not valid." }, { status: 401 });

  let event: { event?: unknown; data?: { reference?: unknown } };
  try {
    event = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return NextResponse.json({ error: "Not JSON." }, { status: 400 });
  }
  const reference = typeof event.data?.reference === "string" ? event.data.reference : "";
  if (event.event !== "charge.success" || !reference) return NextResponse.json({ received: true });

  try {
    const outcome = await confirmPayment(asSystem, provider, reference);
    return NextResponse.json({ received: true, state: outcome.state });
  } catch (err) {
    // A reference we never created (for example another app on the same
    // Paystack account): acknowledge it so Paystack stops retrying.
    if (err instanceof PaymentError && err.code === "not_found") return NextResponse.json({ received: true, state: "ignored" });
    if (err instanceof PaymentError && err.code === "invalid") return NextResponse.json({ received: true, state: "ignored" });
    console.error("paystack webhook failed", err);
    // Paystack retries on a failure, which is what we want while its API is unreachable.
    return NextResponse.json({ error: "Try again later." }, { status: 503 });
  }
}
