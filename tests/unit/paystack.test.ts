import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { createPaystackProvider, verifyPaystackSignature } from "@/server/payments/paystack";
import { PaymentError } from "@/server/payments/types";

const body = Buffer.from(JSON.stringify({ event: "charge.success", data: { reference: "na-abc123" } }));
const secret = "whsec_test_secret";
const now = 1_800_000_000;

function sign(t: number, key = secret, raw = body) {
  return crypto.createHmac("sha512", key).update(`${t}.`).update(raw).digest("hex");
}

describe("Paystack webhook signatures", () => {
  const base = { rawBody: body, legacyHeader: null, signingSecrets: [secret], secretKey: null, nowSeconds: now };

  it("accepts a correctly signed, recent event", () => {
    expect(verifyPaystackSignature({ ...base, signatureHeader: `t=${now},v1=whk_1:${sign(now)}` })).toBe(true);
  });

  it("accepts any matching v1 during a secret rotation", () => {
    const header = `t=${now},v1=whk_old:${sign(now, "whsec_old")},v1=whk_new:${sign(now)}`;
    expect(verifyPaystackSignature({ ...base, signatureHeader: header })).toBe(true);
    expect(verifyPaystackSignature({ ...base, signingSecrets: ["whsec_old", secret], signatureHeader: `t=${now},v1=whk_old:${sign(now, "whsec_old")}` })).toBe(true);
  });

  it("rejects a changed body, a wrong secret, an old timestamp and malformed headers", () => {
    const sig = sign(now);
    expect(verifyPaystackSignature({ ...base, rawBody: Buffer.from("{}"), signatureHeader: `t=${now},v1=whk_1:${sig}` })).toBe(false);
    expect(verifyPaystackSignature({ ...base, signatureHeader: `t=${now},v1=whk_1:${sign(now, "whsec_other")}` })).toBe(false);
    expect(verifyPaystackSignature({ ...base, signatureHeader: `t=${now - 301},v1=whk_1:${sign(now - 301)}` })).toBe(false);
    expect(verifyPaystackSignature({ ...base, signatureHeader: `t=${now},t=${now},v1=whk_1:${sig}` })).toBe(false);
    expect(verifyPaystackSignature({ ...base, signatureHeader: `v1=whk_1:${sig}` })).toBe(false);
    expect(verifyPaystackSignature({ ...base, signatureHeader: `t=${now},v1=${sig}` })).toBe(false);
    expect(verifyPaystackSignature({ ...base, signatureHeader: `t=${now},v1=whk_1:${sig.toUpperCase()}` })).toBe(false);
    expect(verifyPaystackSignature({ ...base, signatureHeader: null })).toBe(false);
    expect(verifyPaystackSignature({ ...base, signingSecrets: [], signatureHeader: `t=${now},v1=whk_1:${sig}` })).toBe(false);
  });

  it("supports the older secret-key header only when a secret key is set", () => {
    const legacy = crypto.createHmac("sha512", "sk_test_key").update(body).digest("hex");
    expect(verifyPaystackSignature({ ...base, signingSecrets: [], signatureHeader: null, legacyHeader: legacy, secretKey: "sk_test_key" })).toBe(true);
    expect(verifyPaystackSignature({ ...base, signingSecrets: [], signatureHeader: null, legacyHeader: legacy, secretKey: null })).toBe(false);
    expect(verifyPaystackSignature({ ...base, signingSecrets: [], signatureHeader: null, legacyHeader: legacy, secretKey: "sk_other" })).toBe(false);
  });
});

describe("Paystack API calls", () => {
  function fakeFetch(status: number, json: unknown, seen: { url?: string; init?: RequestInit }) {
    return (async (url: string, init: RequestInit) => {
      seen.url = url;
      seen.init = init;
      return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
  }

  it("starts a checkout with the amount in pesewas and the secret key on the server", async () => {
    const seen: { url?: string; init?: RequestInit } = {};
    const p = createPaystackProvider({ secretKey: "sk_test_1", fetchImpl: fakeFetch(200, { status: true, data: { authorization_url: "https://checkout.paystack.com/abc" } }, seen) });
    const out = await p.startCheckout({ reference: "na-0123456789", email: "a@example.com", amountMinor: 4900, currency: "GHS", callbackUrl: "https://site/plans/return", metadata: { plan: "pro" } });
    expect(out.redirectUrl).toBe("https://checkout.paystack.com/abc");
    expect(seen.url).toBe("https://api.paystack.co/transaction/initialize");
    expect((seen.init!.headers as Record<string, string>).authorization).toBe("Bearer sk_test_1");
    expect(JSON.parse(String(seen.init!.body))).toMatchObject({ amount: "4900", currency: "GHS", reference: "na-0123456789" });
  });

  it("reads verification results and maps statuses", async () => {
    const seen: { url?: string } = {};
    const ok = createPaystackProvider({ secretKey: "k", fetchImpl: fakeFetch(200, { status: true, data: { status: "success", reference: "na-0123456789", amount: 4900, currency: "ghs", paid_at: "2026-12-13T10:00:00Z", channel: "mobile_money" } }, seen) });
    expect(await ok.verify("na-0123456789")).toMatchObject({ status: "success", amountMinor: 4900, currency: "GHS", reference: "na-0123456789" });
    expect(seen.url).toBe("https://api.paystack.co/transaction/verify/na-0123456789");
    const abandoned = createPaystackProvider({ secretKey: "k", fetchImpl: fakeFetch(200, { status: true, data: { status: "abandoned", amount: 4900 } }, {}) });
    expect((await abandoned.verify("na-0123456789")).status).toBe("failed");
    const ongoing = createPaystackProvider({ secretKey: "k", fetchImpl: fakeFetch(200, { status: true, data: { status: "ongoing" } }, {}) });
    expect((await ongoing.verify("na-0123456789")).status).toBe("pending");
  });

  it("turns API errors and bad references into payment errors", async () => {
    const bad = createPaystackProvider({ secretKey: "k", fetchImpl: fakeFetch(400, { status: false, message: "Invalid key" }, {}) });
    await expect(bad.verify("na-0123456789")).rejects.toBeInstanceOf(PaymentError);
    await expect(bad.verify("../../etc")).rejects.toMatchObject({ code: "invalid" });
    const noUrl = createPaystackProvider({ secretKey: "k", fetchImpl: fakeFetch(200, { status: true, data: { authorization_url: "http://insecure" } }, {}) });
    await expect(noUrl.startCheckout({ reference: "na-0123456789", email: "a@b.c", amountMinor: 1, currency: "GHS", callbackUrl: "x", metadata: {} })).rejects.toMatchObject({ code: "provider" });
  });
});
