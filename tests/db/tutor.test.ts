import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AiError, type ChatTurn, type TutorProvider } from "@/server/ai/types";
import type { Driver, Sql } from "@/server/db/types";
import {
  askTutor,
  listConversations,
  loadConversation,
  PLATFORM_LIMIT_MESSAGE,
  platformAnswersToday,
  trimHistory,
  tutorAllowance,
  TutorError,
} from "@/server/services/tutor";
import { ADMIN, as, createStudent, freshDb } from "../support/db";

let driver: Driver;
let student: string;
let pro: string;
let other: string;

class FakeProvider implements TutorProvider {
  readonly name = "fake";
  readonly model = "fake-model";
  calls: { system: string; messages: ChatTurn[] }[] = [];
  constructor(private readonly behaviour: "answer" | "fail" = "answer") {}
  async reply(input: { system: string; messages: ChatTurn[] }) {
    this.calls.push(input);
    if (this.behaviour === "fail") throw new AiError("unavailable", "down");
    return { text: `Answer ${this.calls.length}`, model: "fake-model-1", truncated: false };
  }
}

const deps = (userId: string, provider: TutorProvider | null) => ({
  asUser: <T>(fn: (sql: Sql) => Promise<T>) => as(driver, userId, fn),
  asSystem: <T>(fn: (sql: Sql) => Promise<T>) => driver.transaction(fn),
  provider,
  userId,
  timeZone: "Africa/Accra",
});

beforeAll(async () => {
  driver = await freshDb();
  student = await createStudent(driver, "Ama Tutor");
  pro = await createStudent(driver, "Kofi Tutor Pro");
  other = await createStudent(driver, "Esi Other");
  await driver.transaction((sql) =>
    sql.query("insert into public.subscriptions (user_id, plan, status, provider) values ($1, 'pro', 'active', 'test')", [pro]),
  );
}, 120_000);

afterAll(async () => {
  await driver.close();
});

describe("AI tutor", () => {
  it("does not send or store anything when no AI service is configured", async () => {
    await expect(askTutor(deps(student, null), { mode: "simple", question: "What is preload?" })).rejects.toMatchObject({
      code: "not_configured",
    });
    const rows = await driver.transaction((sql) => sql.query("select 1 from public.tutor_messages where user_id = $1", [student]));
    expect(rows).toHaveLength(0);
  });

  it("stores nothing when the AI service fails", async () => {
    await expect(askTutor(deps(student, new FakeProvider("fail")), { mode: "simple", question: "Hello?" })).rejects.toBeInstanceOf(AiError);
    expect(await as(driver, student, listConversations)).toHaveLength(0);
  });

  it("rejects empty and over-long questions before calling the service", async () => {
    const provider = new FakeProvider();
    await expect(askTutor(deps(student, provider), { mode: "simple", question: "   " })).rejects.toBeInstanceOf(TutorError);
    await expect(askTutor(deps(student, provider), { mode: "simple", question: "x".repeat(2001) })).rejects.toBeInstanceOf(TutorError);
    expect(provider.calls).toHaveLength(0);
  });

  it("saves a real answer, sends the mode's instructions and keeps the history", async () => {
    const provider = new FakeProvider();
    const first = await askTutor(deps(student, provider), { mode: "exam", question: "Explain shock." });
    expect(first.reply.content).toBe("Answer 1");
    expect(provider.calls[0].system).toContain("nursing examinations");
    expect(provider.calls[0].messages).toEqual([{ role: "user", content: "Explain shock." }]);

    await askTutor(deps(student, provider), { conversationId: first.conversationId, mode: "simple", question: "Simpler please" });
    expect(provider.calls[1].messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);

    const conversation = await as(driver, student, (sql) => loadConversation(sql, first.conversationId));
    expect(conversation?.title).toBe("Explain shock.");
    expect(conversation?.messages.map((m) => [m.role, m.content])).toEqual([
      ["user", "Explain shock."],
      ["assistant", "Answer 1"],
      ["user", "Simpler please"],
      ["assistant", "Answer 2"],
    ]);
    const [stored] = await driver.transaction((sql) =>
      sql.query<{ provider: string; model: string }>(
        "select provider, model from public.tutor_messages where conversation_id = $1 and role = 'assistant' limit 1",
        [first.conversationId],
      ),
    );
    expect(stored).toEqual({ provider: "fake", model: "fake-model-1" });
  });

  it("keeps conversations private and lets only the owner delete them", async () => {
    const [mine] = await as(driver, student, listConversations);
    expect(await as(driver, other, listConversations)).toHaveLength(0);
    expect(await as(driver, other, (sql) => loadConversation(sql, mine.id))).toBeNull();
    expect(await as(driver, ADMIN, (sql) => loadConversation(sql, mine.id))).toBeNull();
    await expect(
      askTutor(deps(other, new FakeProvider()), { conversationId: mine.id, mode: "simple", question: "Hijack" }),
    ).rejects.toMatchObject({ code: "not_found" });

    const notDeleted = await as(driver, other, (sql) => sql.query("delete from public.tutor_conversations where id = $1 returning id", [mine.id]));
    expect(notDeleted).toHaveLength(0);
    await expect(
      as(driver, student, (sql) => sql.query("insert into public.tutor_messages (conversation_id, user_id, role, mode, content) values ($1, $2, 'assistant', 'simple', 'fake')", [mine.id, student])),
    ).rejects.toThrow();
  });

  it("applies the plan's daily allowance", async () => {
    const free = await as(driver, student, (sql) => tutorAllowance(sql, student, "Africa/Accra"));
    expect(free).toEqual({ used: 2, daily: 5, remaining: 3 });
    expect((await as(driver, pro, (sql) => tutorAllowance(sql, pro, "Africa/Accra"))).daily).toBe(100);
    expect((await as(driver, ADMIN, (sql) => tutorAllowance(sql, ADMIN, "Africa/Accra"))).daily).toBe(100);

    const provider = new FakeProvider();
    for (let i = 0; i < 3; i++) await askTutor(deps(student, provider), { mode: "revision", question: `Q${i}` });
    await expect(askTutor(deps(student, provider), { mode: "revision", question: "One more" })).rejects.toMatchObject({ code: "quota" });
    expect(provider.calls).toHaveLength(3);
  });

  it("stops at the app-wide daily limit before calling the service, without using the person's allowance", async () => {
    const usedToday = await driver.transaction((sql) => platformAnswersToday(sql, "Africa/Accra"));
    expect(usedToday).toBeGreaterThan(0);
    const before = await as(driver, other, (sql) => tutorAllowance(sql, other, "Africa/Accra"));

    const provider = new FakeProvider();
    await expect(
      askTutor({ ...deps(other, provider), platformDailyLimit: usedToday }, { mode: "simple", question: "What is shock?" }),
    ).rejects.toMatchObject({ code: "quota", message: PLATFORM_LIMIT_MESSAGE });
    expect(provider.calls).toHaveLength(0);
    const after = await as(driver, other, (sql) => tutorAllowance(sql, other, "Africa/Accra"));
    expect(after.used).toBe(before.used);

    // A limit of 0 pauses the tutor; one above today's total lets the question through.
    await expect(askTutor({ ...deps(other, provider), platformDailyLimit: 0 }, { mode: "simple", question: "Hi" })).rejects.toMatchObject({
      code: "quota",
    });
    const answered = await askTutor({ ...deps(other, provider), platformDailyLimit: usedToday + 1 }, { mode: "simple", question: "What is shock?" });
    expect(answered.reply.content).toBe("Answer 1");
    expect(await driver.transaction((sql) => platformAnswersToday(sql, "Africa/Accra"))).toBe(usedToday + 1);
  });

  it("trims long histories to recent turns that start with a question", () => {
    const turns: ChatTurn[] = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i}` }));
    const kept = trimHistory(turns);
    expect(kept.length).toBeLessThanOrEqual(20);
    expect(kept[0].role).toBe("user");
    expect(kept.at(-1)?.content).toBe("m29");
    const big = trimHistory([
      { role: "user", content: "a".repeat(20000) },
      { role: "assistant", content: "b".repeat(5000) },
      { role: "user", content: "latest" },
    ]);
    expect(big).toEqual([{ role: "user", content: "latest" }]);
  });
});
