import "server-only";
import { TUTOR_MODES, AiError, type ChatTurn, type TutorMode, type TutorProvider } from "@/server/ai/types";
import { tutorSystemPrompt } from "@/server/ai/prompts";
import type { Sql } from "@/server/db";

/**
 * AI tutor. Reads run as the signed-in person (Row Level Security limits them
 * to their own conversations). Writes run on the server, and only after the AI
 * service has answered, so a failed request leaves nothing behind.
 */
export const MAX_QUESTION_LENGTH = 2000;
const HISTORY_MESSAGES = 20;
const HISTORY_CHARACTERS = 24000;

export type Runner = <T>(fn: (sql: Sql) => Promise<T>) => Promise<T>;

export type TutorMessage = { id: string; role: "user" | "assistant"; mode: TutorMode; content: string; createdAt: string };
export type TutorConversationSummary = { id: string; title: string; updatedAt: string; messageCount: number };

export class TutorError extends Error {
  constructor(
    readonly code: "invalid" | "not_found" | "quota",
    message: string,
  ) {
    super(message);
    this.name = "TutorError";
  }
}

export function isTutorMode(value: unknown): value is TutorMode {
  return typeof value === "string" && (TUTOR_MODES as readonly string[]).includes(value);
}

/** Replies used today and the daily allowance for the person running `sql`. */
export async function tutorAllowance(sql: Sql, userId: string, timeZone: string) {
  const [row] = await sql.query<{ used: number; daily: number }>(
    `select (select count(*)::int from public.tutor_messages
              where user_id = $1 and role = 'assistant'
                and created_at >= (date_trunc('day', now() at time zone $2) at time zone $2)) as used,
            public.tutor_daily_limit() as daily`,
    [userId, timeZone],
  );
  return { used: row.used, daily: row.daily, remaining: Math.max(0, row.daily - row.used) };
}

/** Answers the whole app has given today, across every account. Run with owner rights. */
export async function platformAnswersToday(sql: Sql, timeZone: string): Promise<number> {
  const [row] = await sql.query<{ used: number }>(
    `select count(*)::int as used from public.tutor_messages
      where role = 'assistant'
        and created_at >= (date_trunc('day', now() at time zone $1) at time zone $1)`,
    [timeZone],
  );
  return row.used;
}

export const PLATFORM_LIMIT_MESSAGE =
  "The AI tutor has given all the answers it can for today across NurseAcademy. It will be back tomorrow. Your own allowance has not been used.";

export async function listConversations(sql: Sql): Promise<TutorConversationSummary[]> {
  const rows = await sql.query<{ id: string; title: string; updated_at: string; message_count: number }>(
    `select c.id, c.title, c.updated_at::text,
            (select count(*)::int from public.tutor_messages m where m.conversation_id = c.id) as message_count
       from public.tutor_conversations c
      order by c.updated_at desc
      limit 50`,
  );
  return rows.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updated_at, messageCount: r.message_count }));
}

export async function loadConversation(sql: Sql, conversationId: string) {
  const [conversation] = await sql.query<{ id: string; title: string }>(
    "select id, title from public.tutor_conversations where id = $1",
    [conversationId],
  );
  if (!conversation) return null;
  const messages = await sql.query<{ id: string; role: "user" | "assistant"; mode: TutorMode; content: string; created_at: string }>(
    `select id, role, mode, content, created_at::text from public.tutor_messages
      where conversation_id = $1 order by created_at, role desc`,
    [conversationId],
  );
  return {
    id: conversation.id,
    title: conversation.title,
    messages: messages.map((m) => ({ id: m.id, role: m.role, mode: m.mode, content: m.content, createdAt: m.created_at })),
  };
}

/** Keeps the most recent turns that fit, starting with a question. */
export function trimHistory(turns: ChatTurn[]): ChatTurn[] {
  const kept: ChatTurn[] = [];
  let size = 0;
  for (let i = turns.length - 1; i >= 0 && kept.length < HISTORY_MESSAGES; i--) {
    size += turns[i].content.length;
    if (size > HISTORY_CHARACTERS) break;
    kept.unshift(turns[i]);
  }
  while (kept.length && kept[0].role !== "user") kept.shift();
  return kept;
}

export type AskInput = { conversationId?: string | null; mode: TutorMode; question: string };
export type AskResult = { conversationId: string; reply: TutorMessage; truncated: boolean; remaining: number };

export async function askTutor(
  deps: {
    asUser: Runner;
    asSystem: Runner;
    provider: TutorProvider | null;
    userId: string;
    timeZone: string;
    /** Most answers the whole app gives in one day, across every account. Leave out for no app-wide limit. */
    platformDailyLimit?: number;
  },
  input: AskInput,
): Promise<AskResult> {
  const question = input.question.trim();
  if (!isTutorMode(input.mode)) throw new TutorError("invalid", "Choose a tutor mode.");
  if (!question) throw new TutorError("invalid", "Type a question first.");
  if (question.length > MAX_QUESTION_LENGTH) {
    throw new TutorError("invalid", `Questions can be up to ${MAX_QUESTION_LENGTH} characters.`);
  }
  if (!deps.provider) throw new AiError("not_configured", "No AI service is configured.");

  const { history, allowance } = await deps.asUser(async (sql) => {
    const allowance = await tutorAllowance(sql, deps.userId, deps.timeZone);
    if (!input.conversationId) return { history: [] as ChatTurn[], allowance };
    const conversation = await loadConversation(sql, input.conversationId);
    if (!conversation) throw new TutorError("not_found", "That conversation was not found.");
    return { history: conversation.messages.map((m) => ({ role: m.role, content: m.content })), allowance };
  });
  if (allowance.remaining <= 0) {
    throw new TutorError("quota", `You have used today's ${allowance.daily} AI tutor answers. The allowance resets at midnight.`);
  }
  if (deps.platformDailyLimit !== undefined) {
    const used = await deps.asSystem((sql) => platformAnswersToday(sql, deps.timeZone));
    if (used >= deps.platformDailyLimit) throw new TutorError("quota", PLATFORM_LIMIT_MESSAGE);
  }

  const reply = await deps.provider.reply({
    system: tutorSystemPrompt(input.mode),
    messages: trimHistory([...history, { role: "user", content: question }]),
  });

  const saved = await deps.asSystem(async (sql) => {
    let conversationId = input.conversationId ?? null;
    if (conversationId) {
      const owned = await sql.query("select 1 from public.tutor_conversations where id = $1 and user_id = $2 for update", [
        conversationId,
        deps.userId,
      ]);
      if (!owned.length) throw new TutorError("not_found", "That conversation was not found.");
      await sql.query("update public.tutor_conversations set updated_at = now() where id = $1", [conversationId]);
    } else {
      const title = question.replace(/\s+/g, " ").slice(0, 80);
      const [row] = await sql.query<{ id: string }>(
        "insert into public.tutor_conversations (user_id, title) values ($1, $2) returning id",
        [deps.userId, title],
      );
      conversationId = row.id;
    }
    await sql.query(
      `insert into public.tutor_messages (conversation_id, user_id, role, mode, content, created_at)
       values ($1, $2, 'user', $3, $4, now() - interval '1 millisecond')`,
      [conversationId, deps.userId, input.mode, question],
    );
    const [assistant] = await sql.query<{ id: string; created_at: string }>(
      `insert into public.tutor_messages (conversation_id, user_id, role, mode, content, provider, model)
       values ($1, $2, 'assistant', $3, $4, $5, $6) returning id, created_at::text`,
      [conversationId, deps.userId, input.mode, reply.text, deps.provider!.name, reply.model],
    );
    await sql.query(
      "insert into public.activity_log (user_id, kind, ref_id, seconds) values ($1, 'tutor', $2, 60)",
      [deps.userId, conversationId],
    );
    return { conversationId, assistant };
  });

  return {
    conversationId: saved.conversationId,
    reply: { id: saved.assistant.id, role: "assistant", mode: input.mode, content: reply.text, createdAt: saved.assistant.created_at },
    truncated: reply.truncated,
    remaining: allowance.remaining - 1,
  };
}
