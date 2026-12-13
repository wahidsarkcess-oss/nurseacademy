"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Clock, Flag, Send } from "lucide-react";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/components/ui/cn";
import { Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { formatClock } from "@/lib/format";
import { saveAnswerAction, submitExamAction } from "@/server/actions/exams";
import type { PlayerAttempt } from "@/server/services/exams";

type Answer = { selectedOptionIds: string[]; textAnswer: string; flagged: boolean };
type SaveState = "idle" | "saving" | "saved" | "error";

const TYPE_HINT: Record<string, string> = {
  single: "Choose one answer.",
  scenario: "Read the scenario, then choose one answer.",
  true_false: "Choose true or false.",
  multiple: "Select all answers that apply.",
  short_answer: "Type a short answer. Spelling and wording must match an accepted answer to be marked correct.",
};

const LETTERS = "ABCDEFGHIJ";

function isAnswered(a: Answer | undefined) {
  return Boolean(a && (a.selectedOptionIds.length > 0 || a.textAnswer.trim() !== ""));
}

export function ExamPlayer({ attempt }: { attempt: PlayerAttempt }) {
  const router = useRouter();
  const toast = useToast();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(attempt.questions.map((q) => [q.id, q.answer ?? { selectedOptionIds: [], textAnswer: "", flagged: false }])),
  );
  const [saveState, setSaveState] = useState<Record<string, SaveState>>({});
  const [confirming, setConfirming] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const [remaining, setRemaining] = useState<number | null>(attempt.remainingSeconds);
  const deadline = useRef<number | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const inFlight = useRef(new Set<Promise<unknown>>());
  const latest = useRef(answers);
  const submitted = useRef(false);

  useEffect(() => {
    latest.current = answers;
  }, [answers]);

  const question = attempt.questions[index];
  const answer = answers[question.id];
  const answeredCount = useMemo(() => attempt.questions.filter((q) => isAnswered(answers[q.id])).length, [answers, attempt.questions]);
  const flaggedCount = useMemo(() => attempt.questions.filter((q) => answers[q.id]?.flagged).length, [answers, attempt.questions]);
  const anySaving = Object.values(saveState).some((s) => s === "saving");

  const save = useCallback(
    (questionId: string) => {
      const a = latest.current[questionId];
      setSaveState((s) => ({ ...s, [questionId]: "saving" }));
      const p = saveAnswerAction({ attemptId: attempt.id, questionId, ...a })
        .then((res) => {
          setSaveState((s) => ({ ...s, [questionId]: res.ok ? "saved" : "error" }));
          if (!res.ok) toast.show(res.error, "error");
        })
        .catch(() => {
          setSaveState((s) => ({ ...s, [questionId]: "error" }));
          toast.show("Your answer could not be saved. Check your connection and try again.", "error");
        })
        .finally(() => inFlight.current.delete(p));
      inFlight.current.add(p);
      return p;
    },
    [attempt.id, toast],
  );

  const schedule = useCallback(
    (questionId: string, delay: number) => {
      const existing = timers.current.get(questionId);
      if (existing) clearTimeout(existing);
      if (delay === 0) {
        timers.current.delete(questionId);
        void save(questionId);
        return;
      }
      timers.current.set(
        questionId,
        setTimeout(() => {
          timers.current.delete(questionId);
          void save(questionId);
        }, delay),
      );
    },
    [save],
  );

  const flush = useCallback(async () => {
    for (const [questionId, t] of timers.current) {
      clearTimeout(t);
      timers.current.delete(questionId);
      void save(questionId);
    }
    await Promise.allSettled([...inFlight.current]);
  }, [save]);

  function update(questionId: string, change: Partial<Answer>, delay = 0) {
    const next = { ...latest.current[questionId], ...change };
    latest.current = { ...latest.current, [questionId]: next };
    setAnswers(latest.current);
    schedule(questionId, delay);
  }

  function choose(optionId: string) {
    const current = answer.selectedOptionIds;
    if (question.type === "multiple") {
      update(question.id, {
        selectedOptionIds: current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId],
      });
    } else {
      update(question.id, { selectedOptionIds: [optionId] });
    }
  }

  const submit = useCallback(
    (auto: boolean) => {
      if (submitted.current) return;
      submitted.current = true;
      startSubmit(async () => {
        await flush();
        const res = await submitExamAction(attempt.id);
        if (!res.ok) {
          submitted.current = false;
          toast.show(res.error, "error");
          return;
        }
        toast.show(auto ? "Time is up. Your saved answers have been marked." : "Exam submitted and marked.", "success");
        setConfirming(false);
        router.refresh();
      });
    },
    [attempt.id, flush, router, toast],
  );

  // Countdown, measured against the deadline so a sleeping tab cannot add time.
  useEffect(() => {
    if (attempt.remainingSeconds === null) return;
    deadline.current = Date.now() + attempt.remainingSeconds * 1000;
    const tick = () => {
      const left = Math.max(0, Math.round((deadline.current! - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) submit(true);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [attempt.remainingSeconds, submit]);

  // Warn before leaving while an answer is still being saved.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (timers.current.size > 0 || inFlight.current.size > 0) e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  const unanswered = attempt.questions.length - answeredCount;
  const lowTime = remaining !== null && remaining <= 60;
  const state = saveState[question.id];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-4">
        <div className="sticky top-16 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
          <div className="text-sm text-slate-600">
            Question <span className="font-semibold text-navy-900">{index + 1}</span> of {attempt.questions.length}
            <span className="mx-2 text-slate-300">|</span>
            {answeredCount} answered
          </div>
          {remaining !== null ? (
            <div
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold tabular-nums",
                lowTime ? "bg-red-50 text-red-700" : "bg-navy-50 text-navy-800",
              )}
              role="timer"
              aria-live={lowTime ? "assertive" : "off"}
              aria-label={`Time left: ${formatClock(remaining)}`}
            >
              <Clock className="size-4" aria-hidden />
              {formatClock(remaining)}
            </div>
          ) : (
            <Badge tone="slate">Untimed</Badge>
          )}
        </div>

        <Card>
          <CardBody className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="navy">{question.subject}</Badge>
              {question.topic ? <Badge tone="slate">{question.topic}</Badge> : null}
              <Badge tone="slate" className="capitalize">
                {question.difficulty}
              </Badge>
              {question.isSample ? <SampleBadge /> : null}
            </div>

            {question.scenario ? (
              <div className="rounded-xl border-l-4 border-teal-500 bg-teal-50/60 px-4 py-3 text-sm text-slate-800">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-teal-800">Clinical scenario</p>
                {question.scenario}
              </div>
            ) : null}

            <div>
              <h2 className="text-lg font-semibold text-navy-950" id={`q-${question.id}`}>
                {question.number}. {question.stem}
              </h2>
              <p className="mt-1 text-sm text-slate-500">{TYPE_HINT[question.type]}</p>
            </div>

            {question.type === "short_answer" ? (
              <Textarea
                rows={3}
                maxLength={4000}
                aria-labelledby={`q-${question.id}`}
                value={answer.textAnswer}
                placeholder="Type your answer"
                onChange={(e) => update(question.id, { textAnswer: e.target.value }, 800)}
                onBlur={() => timers.current.has(question.id) && schedule(question.id, 0)}
              />
            ) : (
              <div className="space-y-2" role={question.type === "multiple" ? "group" : "radiogroup"} aria-labelledby={`q-${question.id}`}>
                {question.options.map((o, i) => {
                  const checked = answer.selectedOptionIds.includes(o.id);
                  return (
                    <label
                      key={o.id}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm transition",
                        checked ? "border-teal-500 bg-teal-50 ring-1 ring-teal-500" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <input
                        type={question.type === "multiple" ? "checkbox" : "radio"}
                        name={`answer-${question.id}`}
                        className="mt-0.5 size-4 accent-teal-600"
                        checked={checked}
                        onChange={() => choose(o.id)}
                      />
                      <span className="font-semibold text-slate-500">{LETTERS[i]}.</span>
                      <span className="text-slate-800">{o.label}</span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <Button
                size="sm"
                variant={answer.flagged ? "secondary" : "ghost"}
                icon={<Flag className={cn("size-4", answer.flagged && "fill-amber-400 text-amber-500")} aria-hidden />}
                onClick={() => update(question.id, { flagged: !answer.flagged })}
                aria-pressed={answer.flagged}
              >
                {answer.flagged ? "Flagged for review" : "Flag for review"}
              </Button>
              <span className="text-xs text-slate-500" aria-live="polite">
                {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Not saved" : ""}
              </span>
            </div>
          </CardBody>
        </Card>

        <div className="flex items-center justify-between gap-3">
          <Button variant="secondary" icon={<ChevronLeft className="size-4" aria-hidden />} disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
            Previous
          </Button>
          {index < attempt.questions.length - 1 ? (
            <Button variant="primary" onClick={() => setIndex((i) => i + 1)}>
              Next <ChevronRight className="size-4" aria-hidden />
            </Button>
          ) : (
            <Button variant="accent" icon={<Send className="size-4" aria-hidden />} onClick={() => setConfirming(true)}>
              Finish and submit
            </Button>
          )}
        </div>
      </div>

      <aside className="space-y-4">
        <Card>
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-navy-900">Questions</h2>
              {flaggedCount ? <Badge tone="amber">{flaggedCount} flagged</Badge> : null}
            </div>
            <nav aria-label="Jump to a question" className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-5">
              {attempt.questions.map((q, i) => {
                const a = answers[q.id];
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-current={i === index ? "step" : undefined}
                    aria-label={`Question ${i + 1}${isAnswered(a) ? ", answered" : ", not answered"}${a?.flagged ? ", flagged" : ""}`}
                    className={cn(
                      "relative flex h-9 items-center justify-center rounded-lg border text-sm font-medium",
                      i === index ? "border-navy-700 bg-navy-800 text-white" : isAnswered(a) ? "border-teal-300 bg-teal-50 text-teal-800" : "border-slate-200 text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {i + 1}
                    {a?.flagged ? <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-amber-400 ring-2 ring-white" aria-hidden /> : null}
                  </button>
                );
              })}
            </nav>
            <ul className="space-y-1 text-xs text-slate-500">
              <li className="flex items-center gap-2"><span className="size-3 rounded border border-teal-300 bg-teal-50" aria-hidden /> Answered</li>
              <li className="flex items-center gap-2"><span className="size-3 rounded border border-slate-200" aria-hidden /> Not answered</li>
              <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-amber-400" aria-hidden /> Flagged</li>
            </ul>
            <Button className="w-full" variant="accent" icon={<Send className="size-4" aria-hidden />} loading={submitting} onClick={() => setConfirming(true)}>
              Submit exam
            </Button>
            <p className="text-xs text-slate-500">Answers save as you go. You can leave and come back to this exam from Practice exams.</p>
          </CardBody>
        </Card>
      </aside>

      <ConfirmDialog
        open={confirming}
        tone="primary"
        title="Submit this practice exam?"
        description={
          <>
            {unanswered > 0 ? (
              <span>
                You have <strong>{unanswered}</strong> unanswered question{unanswered === 1 ? "" : "s"}, which will be marked as wrong.{" "}
              </span>
            ) : (
              <span>You have answered every question. </span>
            )}
            {flaggedCount > 0 ? <span>{flaggedCount} question{flaggedCount === 1 ? " is" : "s are"} flagged. </span> : null}
            After you submit, you cannot change your answers.
            {anySaving ? " Your last answers will finish saving first." : ""}
          </>
        }
        confirmLabel="Submit and mark"
        busy={submitting}
        onConfirm={() => submit(false)}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
