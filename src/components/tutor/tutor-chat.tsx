"use client";

import { Bot, Info, SendHorizontal, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { FormAlert, Select, Textarea } from "@/components/ui/form";
import { askTutorAction } from "@/server/actions/tutor";
import { TUTOR_MODE_LABELS, TUTOR_MODES, type TutorMode } from "@/server/ai/types";

export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; mode: TutorMode };

const MAX_LENGTH = 2000;

const QUICK_ACTIONS: { label: string; text: string; mode?: TutorMode }[] = [
  { label: "Explain a concept", text: "Explain this concept: " },
  { label: "Define a term", text: "What does this term mean, and how is it used in nursing? Term: ", mode: "simple" },
  { label: "Revision summary", text: "Write a revision summary of: ", mode: "revision" },
  { label: "Practice questions", text: "Write 5 practice multiple-choice questions, with answers and short rationales, on: ", mode: "exam" },
  { label: "Flashcards", text: "Make 10 flashcards (question, then answer) on: ", mode: "revision" },
  { label: "Calculation steps", text: "Work through this calculation step by step: " },
  { label: "Clinical scenario", text: "Give me a short clinical scenario to practise on, then ask me what I would do. Topic: ", mode: "clinical" },
  { label: "Check my answer", text: "Here is a question and my answer. Tell me if I am right and explain why.\nQuestion: \nMy answer: ", mode: "exam" },
];

export function MessageBubble({ message, sample }: { message: Pick<ChatMessage, "role" | "content" | "mode">; sample?: boolean }) {
  const mine = message.role === "user";
  return (
    <div className={cn("flex gap-3", mine && "flex-row-reverse")}>
      <span
        className={cn(
          "mt-1 flex size-8 shrink-0 items-center justify-center rounded-full",
          mine ? "bg-navy-100 text-navy-800" : "bg-teal-100 text-teal-800",
        )}
        aria-hidden
      >
        {mine ? <UserRound className="size-4" /> : <Bot className="size-4" />}
      </span>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
          mine ? "bg-navy-800 text-white" : "border border-slate-200 bg-white text-slate-800",
        )}
      >
        <p className="sr-only">{mine ? "You:" : sample ? "Sample tutor answer:" : "AI tutor:"}</p>
        <div className="whitespace-pre-wrap break-words">{message.content}</div>
        {!mine ? (
          <p className="mt-2 text-xs text-slate-400">
            {sample ? "Sample answer" : TUTOR_MODE_LABELS[message.mode].label}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function TutorChat({
  configured,
  conversationId,
  initialMessages,
  initialPrompt,
  initialMode,
  remaining,
  daily,
}: {
  configured: boolean;
  conversationId: string | null;
  initialMessages: ChatMessage[];
  initialPrompt: string;
  initialMode: TutorMode;
  remaining: number;
  daily: number;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<TutorMode>(initialMode);
  const [text, setText] = useState(initialPrompt.slice(0, MAX_LENGTH));
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; info: boolean } | null>(null);
  const [left, setLeft] = useState(remaining);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, pendingQuestion]);

  function send() {
    const question = text.trim();
    if (!question || isPending) return;
    setError(null);
    setNotice(null);
    setPendingQuestion(question);
    startTransition(async () => {
      const result = await askTutorAction({ conversationId, mode, question });
      setPendingQuestion(null);
      if (!result.ok) {
        setError({ text: result.error, info: result.code === "not_configured" });
        return;
      }
      const data = result.data!;
      setMessages((prev) => [...prev, { id: `${data.reply.id}-q`, role: "user", content: question, mode }, data.reply]);
      setText("");
      setLeft(data.remaining);
      if (data.truncated) setNotice("This answer reached the length limit and was cut short. Ask the tutor to continue.");
      if (!conversationId) router.replace(`/tutor?c=${data.conversationId}`, { scroll: false });
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-h-48 space-y-4" aria-live="polite">
        {messages.length === 0 && !pendingQuestion ? (
          <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            Ask a question, or start from one of the suggestions below.
          </p>
        ) : null}
        {messages.map((m) => (
          <MessageBubble key={m.id} message={m} />
        ))}
        {pendingQuestion ? (
          <>
            <MessageBubble message={{ role: "user", content: pendingQuestion, mode }} />
            <p className="flex items-center gap-2 pl-11 text-sm text-slate-500">
              <span className="size-2 animate-pulse rounded-full bg-teal-500" aria-hidden /> The tutor is writing an answer…
            </p>
          </>
        ) : null}
        <div ref={end} />
      </div>

      {error ? (
        error.info ? (
          <div className="flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <Info className="mt-0.5 size-5 shrink-0 text-slate-500" aria-hidden />
            <p>{error.text}</p>
          </div>
        ) : (
          <FormAlert>{error.text}</FormAlert>
        )
      ) : null}
      {notice ? <FormAlert tone="info">{notice}</FormAlert> : null}

      <div className="flex flex-wrap gap-2" aria-label="Suggestions">
        {QUICK_ACTIONS.map((a) => (
          <button
            key={a.label}
            type="button"
            className="rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-700 hover:border-teal-400 hover:text-teal-800"
            onClick={() => {
              setText(a.text);
              if (a.mode) setMode(a.mode);
              requestAnimationFrame(() => {
                box.current?.focus();
                box.current?.setSelectionRange(a.text.length, a.text.length);
              });
            }}
          >
            {a.label}
          </button>
        ))}
      </div>

      <form
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="tutor-mode" className="text-sm font-medium text-slate-700">
            Mode
          </label>
          <Select id="tutor-mode" value={mode} onChange={(e) => setMode(e.target.value as TutorMode)} className="w-auto">
            {TUTOR_MODES.map((m) => (
              <option key={m} value={m}>
                {TUTOR_MODE_LABELS[m].label}
              </option>
            ))}
          </Select>
          <span className="text-xs text-slate-500">{TUTOR_MODE_LABELS[mode].description}</span>
        </div>
        <label htmlFor="tutor-question" className="sr-only">
          Your question
        </label>
        <Textarea
          id="tutor-question"
          ref={box}
          rows={4}
          maxLength={MAX_LENGTH}
          value={text}
          placeholder="For example: Explain the difference between type 1 and type 2 respiratory failure."
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {text.length}/{MAX_LENGTH} characters
            {configured ? ` · ${left} of ${daily} answers left today` : " · No AI service connected"}
          </p>
          <Button type="submit" variant="accent" loading={isPending} disabled={!text.trim()} icon={<SendHorizontal className="size-4" />}>
            Ask the tutor
          </Button>
        </div>
      </form>
    </div>
  );
}
