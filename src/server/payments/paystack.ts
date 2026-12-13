import "server-only";

import crypto from "node:crypto";
import { PaymentError, type CheckoutRequest, type PaymentProvider, type ProviderTransaction } from "./types";

/**
 * Paystack (https://paystack.com/docs/api/transaction/).
 * - Checkout: POST /transaction/initialize, then send the person to authorization_url.
 * - Confirmation: GET /transaction/verify/:reference with the secret key.
 * Amounts are in the currency's subunit (pesewas for GHS).
 */
export type PaystackOptions = { secretKey: string; baseUrl?: string; fetchImpl?: typeof fetch; timeoutMs?: number };

type PaystackEnvelope<T> = { status: boolean; message?: string; data?: T };

const REFERENCE = /^[A-Za-z0-9.=-]{6,100}$/;

export function createPaystackProvider(options: PaystackOptions): PaymentProvider {
  const baseUrl = (options.baseUrl ?? "https://api.paystack.co").replace(/\/+$/, "");
  const doFetch = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 15000;

  async function call<T>(path: string, init: RequestInit): Promise<T> {
    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, {
        ...init,
        headers: { authorization: `Bearer ${options.secretKey}`, "content-type": "application/json", ...init.headers },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch {
      throw new PaymentError("provider", "Paystack could not be reached. Please try again in a moment.");
    }
    let body: PaystackEnvelope<T> | null = null;
    try {
      body = (await res.json()) as PaystackEnvelope<T>;
    } catch {
      body = null;
    }
    if (!res.ok || !body?.status || body.data === undefined) {
      if (res.status === 404) throw new PaymentError("not_found", "Paystack has no transaction with that reference.");
      throw new PaymentError("provider", "Paystack did not accept the request. Please try again later.");
    }
    return body.data;
  }

  return {
    id: "paystack",
    label: "Paystack",
    async startCheckout(request: CheckoutRequest) {
      if (!REFERENCE.test(request.reference)) throw new PaymentError("invalid", "That payment reference is not valid.");
      const data = await call<{ authorization_url?: string }>("/transaction/initialize", {
        method: "POST",
        body: JSON.stringify({
          email: request.email,
          amount: String(request.amountMinor),
          currency: request.currency,
          reference: request.reference,
          callback_url: request.callbackUrl,
          metadata: JSON.stringify(request.metadata),
        }),
      });
      const url = data.authorization_url;
      if (!url || !/^https:\/\//.test(url)) throw new PaymentError("provider", "Paystack did not return a checkout page.");
      return { redirectUrl: url };
    },
    async verify(reference: string): Promise<ProviderTransaction> {
      if (!REFERENCE.test(reference)) throw new PaymentError("invalid", "That payment reference is not valid.");
      const data = await call<{
        reference?: string;
        status?: string;
        amount?: number | string;
        currency?: string;
        paid_at?: string | null;
        channel?: string;
        gateway_response?: string;
      }>(`/transaction/verify/${encodeURIComponent(reference)}`, { method: "GET" });
      const raw = data.status ?? "";
      const status: ProviderTransaction["status"] =
        raw === "success" ? "success" : ["failed", "abandoned", "reversed"].includes(raw) ? "failed" : "pending";
      return {
        reference: data.reference ?? "",
        status,
        amountMinor: Number(data.amount ?? NaN),
        currency: (data.currency ?? "").toUpperCase(),
        paidAt: data.paid_at ?? null,
        summary: {
          provider_status: raw || null,
          channel: data.channel ?? null,
          gateway_response: data.gateway_response ? String(data.gateway_response).slice(0, 200) : null,
          paid_at: data.paid_at ?? null,
        },
      };
    },
  };
}

/** Seconds either side of the server clock that a signed event may carry. */
export const SIGNATURE_TOLERANCE_SECONDS = 300;

function hmacSha512(key: string, parts: (string | Buffer)[]): Buffer {
  const h = crypto.createHmac("sha512", key);
  for (const p of parts) h.update(p);
  return h.digest();
}

function equalHex(expected: Buffer, hex: string): boolean {
  if (!/^[0-9a-f]{128}$/.test(hex)) return false;
  const given = Buffer.from(hex, "hex");
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/**
 * Checks that a webhook really came from Paystack.
 * - Paystack-Signature: "t=<unix seconds>,v1=<key id>:<hex>" signed with the
 *   webhook signing secret (whsec_...) over "<t>." + raw body. Several v1
 *   entries can appear while a secret is being rotated.
 * - x-paystack-signature (older): hex HMAC of the raw body with the secret key.
 * The webhook still never trusts the event itself: it only prompts the server
 * to ask Paystack about the payment.
 */
export function verifyPaystackSignature(input: {
  rawBody: Buffer;
  signatureHeader: string | null;
  legacyHeader: string | null;
  signingSecrets: string[];
  secretKey: string | null;
  nowSeconds?: number;
}): boolean {
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (input.signatureHeader && input.signingSecrets.length > 0) {
    let t: number | null = null;
    let tSeen = 0;
    const signatures: string[] = [];
    for (const part of input.signatureHeader.split(",")) {
      const eq = part.indexOf("=");
      if (eq < 0) continue;
      const key = part.slice(0, eq).trim();
      const value = part.slice(eq + 1).trim();
      if (key === "t") {
        tSeen += 1;
        t = /^\d+$/.test(value) ? Number(value) : null;
      } else if (key === "v1") {
        const colon = value.indexOf(":");
        if (colon > 0) signatures.push(value.slice(colon + 1).trim());
      }
    }
    if (tSeen !== 1 || t === null || signatures.length === 0) return false;
    if (Math.abs(now - t) > SIGNATURE_TOLERANCE_SECONDS) return false;
    for (const secret of input.signingSecrets) {
      const expected = hmacSha512(secret, [`${t}.`, input.rawBody]);
      if (signatures.some((s) => equalHex(expected, s))) return true;
    }
    return false;
  }
  if (input.legacyHeader && input.secretKey) {
    return equalHex(hmacSha512(input.secretKey, [input.rawBody]), input.legacyHeader.trim().toLowerCase());
  }
  return false;
}
