import { afterEach, describe, expect, it, vi } from "vitest";
import { AnthropicTutorProvider } from "@/server/ai/anthropic";
import { aiConfig, DEFAULT_DAILY_LIMIT, readDailyLimit } from "@/server/ai/config";
import { tutorSystemPrompt } from "@/server/ai/prompts";
import { AiError } from "@/server/ai/types";

const config = { provider: "anthropic" as const, apiKey: "test-key", model: "claude-opus-5-5", effort: "medium" as const, dailyLimit: 200 };

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "request-id": "req_test" } }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const message = (overrides: Record<string, unknown> = {}) => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-opus-5-5",
  content: [{ type: "text", text: "Preload is the stretch of the ventricle." }],
  stop_reason: "end_turn",
  stop_details: null,
  usage: { input_tokens: 10, output_tokens: 10 },
  ...overrides,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("AI settings", () => {
  it("is off unless a provider and key are set", () => {
    vi.stubEnv("AI_PROVIDER", "");
    vi.stubEnv("AI_API_KEY", "");
    expect(aiConfig()).toBeNull();
    vi.stubEnv("AI_PROVIDER", "anthropic");
    expect(aiConfig()).toBeNull();
    vi.stubEnv("AI_API_KEY", "k");
    vi.stubEnv("AI_MODEL", "");
    vi.stubEnv("AI_DAILY_LIMIT", "");
    expect(aiConfig()).toMatchObject({ provider: "anthropic", model: "claude-haiku-5-5", effort: "medium", dailyLimit: DEFAULT_DAILY_LIMIT });
    vi.stubEnv("AI_MODEL", "claude-sonnet-5-5");
    vi.stubEnv("AI_DAILY_LIMIT", "50");
    expect(aiConfig()).toMatchObject({ model: "claude-sonnet-5-5", dailyLimit: 50 });
    vi.stubEnv("AI_PROVIDER", "somethingelse");
    expect(aiConfig()).toBeNull();
  });
});

describe("app-wide daily limit setting", () => {
  it("accepts whole numbers from 0 and falls back to the default otherwise", () => {
    expect(readDailyLimit(undefined)).toBe(DEFAULT_DAILY_LIMIT);
    expect(readDailyLimit("0")).toBe(0);
    expect(readDailyLimit("75")).toBe(75);
    expect(readDailyLimit("-5")).toBe(DEFAULT_DAILY_LIMIT);
    expect(readDailyLimit("ten")).toBe(DEFAULT_DAILY_LIMIT);
    expect(readDailyLimit("2.5")).toBe(DEFAULT_DAILY_LIMIT);
    expect(readDailyLimit("999999999")).toBe(100_000);
  });
});

describe("Anthropic tutor provider", () => {
  it("sends effort but no fallback setting to Claude Haiku 5.5, which has no server-side fallback", async () => {
    const fetchMock = stubFetch(200, message({ model: "claude-haiku-5-5" }));
    await new AnthropicTutorProvider({ ...config, model: "claude-haiku-5-5" }).reply({
      system: "s",
      messages: [{ role: "user", content: "What is preload?" }],
    });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("claude-haiku-5-5");
    expect(body.output_config).toEqual({ effort: "medium" });
    expect(body.fallbacks).toBeUndefined();
    expect(new Headers(init.headers).get("anthropic-beta") ?? "").not.toContain("server-side-fallback");
  });

  it("sends the system prompt, mode effort and fallback setting, and returns the text", async () => {
    const fetchMock = stubFetch(200, message());
    const reply = await new AnthropicTutorProvider(config).reply({
      system: tutorSystemPrompt("simple"),
      messages: [{ role: "user", content: "What is preload?" }],
    });
    expect(reply).toEqual({ text: "Preload is the stretch of the ventricle.", model: "claude-opus-5-5", truncated: false });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.output_config).toEqual({ effort: "medium" });
    expect(body.fallbacks).toBe("default");
    expect(body.system).toContain("NurseAcademy AI tutor");
    expect(body.messages).toEqual([{ role: "user", content: "What is preload?" }]);
    expect(new Headers(init.headers).get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
  });

  it("treats a refusal as an error, never as an answer", async () => {
    stubFetch(200, message({ content: [], stop_reason: "refusal", stop_details: { type: "refusal", category: null, explanation: null } }));
    await expect(new AnthropicTutorProvider(config).reply({ system: "s", messages: [{ role: "user", content: "q" }] })).rejects.toMatchObject({
      code: "refused",
    });
  });

  it("marks a reply cut off at the length limit", async () => {
    stubFetch(200, message({ stop_reason: "max_tokens" }));
    const reply = await new AnthropicTutorProvider(config).reply({ system: "s", messages: [{ role: "user", content: "q" }] });
    expect(reply.truncated).toBe(true);
  });

  it("maps API failures to tutor errors", async () => {
    stubFetch(401, { type: "error", error: { type: "authentication_error", message: "bad key" } });
    await expect(new AnthropicTutorProvider(config).reply({ system: "s", messages: [{ role: "user", content: "q" }] })).rejects.toMatchObject({
      code: "rejected",
    });
    stubFetch(400, { type: "error", error: { type: "invalid_request_error", message: "bad" } });
    await expect(new AnthropicTutorProvider(config).reply({ system: "s", messages: [{ role: "user", content: "q" }] })).rejects.toBeInstanceOf(AiError);
  });

  it("leaves out effort and fallbacks for models that do not take them", async () => {
    const fetchMock = stubFetch(200, message({ model: "claude-haiku-4-5" }));
    await new AnthropicTutorProvider({ ...config, model: "claude-haiku-4-5" }).reply({ system: "s", messages: [{ role: "user", content: "q" }] });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.output_config).toBeUndefined();
    expect(body.fallbacks).toBeUndefined();
  });
});
