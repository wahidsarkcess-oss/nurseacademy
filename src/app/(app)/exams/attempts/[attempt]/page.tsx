import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, CircleHelp, MessageCircleQuestion, X } from "lucide-react";
import { z } from "zod";
import { ExamPlayer } from "@/components/exams/exam-player";
import { TopicScoreChart } from "@/components/exams/exam-charts";
import { PracticeNotice } from "@/components/exams/practice-notice";
import { SaveQuestionButton } from "@/components/exams/save-question-button";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { PageHeader } from "@/components/ui/feedback";
import { formatDateTime, formatDuration, formatPercent } from "@/lib/format";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { loadAttemptForPlayer, loadAttemptResult, QUESTION_TYPE_LABELS, type ReviewQuestion } from "@/server/services/exams";

export const metadata: Metadata = { title: "Practice exam" };

const LETTERS = "ABCDEFGHIJ";
const FILTERS = [
  { key: "all", label: "All questions" },
  { key: "wrong", label: "Wrong or unanswered" },
  { key: "flagged", label: "Flagged" },
] as const;

function tutorHref(q: ReviewQuestion) {
  const correct = q.options.filter((o) => q.correctOptionIds.includes(o.id)).map((o) => o.label);
  const answer = correct.length ? correct.join("; ") : q.acceptedAnswers[0] ?? "";
  const prompt = `Please explain this practice question. Why is the answer "${answer}" correct, and why are the other options wrong?\n\n${
    q.scenario ? `Scenario: ${q.scenario}\n\n` : ""
  }Question: ${q.stem}${q.options.length ? `\nOptions: ${q.options.map((o, i) => `${LETTERS[i]}. ${o.label}`).join(" | ")}` : ""}`;
  return `/tutor?mode=exam&prompt=${encodeURIComponent(prompt.slice(0, 1800))}`;
}

function ReviewCard({ q, own }: { q: ReviewQuestion; own: boolean }) {
  const selected = q.answer?.selectedOptionIds ?? [];
  return (
    <Card id={`question-${q.number}`}>
      <CardBody className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {q.isCorrect === true ? (
              <Badge tone="green"><Check className="size-3.5" aria-hidden /> Correct</Badge>
            ) : q.isCorrect === false ? (
              <Badge tone="red"><X className="size-3.5" aria-hidden /> {q.answered ? "Incorrect" : "Not answered"}</Badge>
            ) : (
              <Badge tone="slate"><CircleHelp className="size-3.5" aria-hidden /> Not marked automatically</Badge>
            )}
            <Badge tone="slate">{QUESTION_TYPE_LABELS[q.type]}</Badge>
            <Badge tone="navy">{q.subject}</Badge>
            {q.topic ? <Badge tone="slate">{q.topic}</Badge> : null}
            {q.answer?.flagged ? <Badge tone="amber">Flagged</Badge> : null}
          </div>
          {own ? <SaveQuestionButton questionId={q.id} saved={q.saved} /> : null}
        </div>

        {q.scenario ? (
          <div className="rounded-xl border-l-4 border-teal-500 bg-teal-50/60 px-4 py-3 text-sm text-slate-800">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-teal-800">Clinical scenario</p>
            {q.scenario}
          </div>
        ) : null}
        <h3 className="font-semibold text-navy-950">
          {q.number}. {q.stem}
        </h3>

        {q.type === "short_answer" ? (
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Your answer</dt>
              <dd className="mt-1 whitespace-pre-wrap text-slate-800">{q.answer?.textAnswer.trim() || <span className="text-slate-400">No answer</span>}</dd>
            </div>
            <div className="rounded-xl border border-green-200 bg-green-50 p-3">
              <dt className="text-xs font-medium uppercase tracking-wide text-green-800">Accepted answers</dt>
              <dd className="mt-1 text-green-900">{q.acceptedAnswers.join(", ")}</dd>
            </div>
          </dl>
        ) : (
          <ul className="space-y-2">
            {q.options.map((o, i) => {
              const isRight = q.correctOptionIds.includes(o.id);
              const chosen = selected.includes(o.id);
              return (
                <li
                  key={o.id}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border px-4 py-2.5 text-sm",
                    isRight ? "border-green-300 bg-green-50" : chosen ? "border-red-300 bg-red-50" : "border-slate-200",
                  )}
                >
                  <span className="font-semibold text-slate-500">{LETTERS[i]}.</span>
                  <span className="flex-1 text-slate-800">{o.label}</span>
                  {isRight ? <span className="text-xs font-semibold text-green-800">Correct answer</span> : null}
                  {chosen ? <span className={cn("text-xs font-semibold", isRight ? "text-green-800" : "text-red-700")}>Your answer</span> : null}
                </li>
              );
            })}
          </ul>
        )}

        {q.explanation ? (
          <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <p className="mb-1 font-semibold text-navy-900">Explanation</p>
            {q.explanation}
          </div>
        ) : null}
        {own ? (
          <Link href={tutorHref(q)} className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:underline">
            <MessageCircleQuestion className="size-4" aria-hidden /> Ask the AI tutor about this question
          </Link>
        ) : null}
      </CardBody>
    </Card>
  );
}

export default async function AttemptPage(props: PageProps<"/exams/attempts/[attempt]">) {
  const user = await requireUser();
  const { attempt: rawId } = await props.params;
  const search = await props.searchParams;
  const parsed = z.uuid().safeParse(rawId);
  if (!parsed.success) notFound();
  const attemptId = parsed.data;

  const player = await asCurrentUser((sql) => loadAttemptForPlayer(sql, attemptId));
  if (player && player.status === "in_progress") {
    return (
      <div className="space-y-6">
        <PageHeader
          title={player.title}
          description={`${player.questions.length} questions · ${player.timeLimitSeconds ? `${Math.round(player.timeLimitSeconds / 60)} minute time limit` : "Untimed"} · Pass mark ${player.passMark}%`}
          actions={player.isSample ? <SampleBadge /> : undefined}
        />
        <ExamPlayer attempt={player} />
      </div>
    );
  }

  const result = await asCurrentUser((sql) => loadAttemptResult(sql, user.id, attemptId));
  if (!result) notFound();

  const filter = FILTERS.find((f) => f.key === search.show)?.key ?? "all";
  const shown = result.questions.filter((q) =>
    filter === "wrong" ? q.isCorrect === false : filter === "flagged" ? q.answer?.flagged : true,
  );
  const passed = result.percentage !== null && result.percentage >= result.passMark;
  const weak = result.topics.filter((t) => t.percentage < 60);

  return (
    <div className="space-y-6">
      <Link href="/exams" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-900">
        <ArrowLeft className="size-4" aria-hidden /> Practice exams
      </Link>
      <PageHeader
        title={result.title}
        description={result.submittedAt ? `Submitted ${formatDateTime(result.submittedAt)}${result.isOwn ? "" : " · You are viewing a student's attempt"}` : undefined}
        actions={result.isSample ? <SampleBadge /> : undefined}
      />
      <PracticeNotice />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Result summary">
        <Card className="p-5">
          <p className="text-sm text-slate-500">Score</p>
          <p className="mt-1 text-3xl font-bold text-navy-900">{formatPercent(result.percentage)}</p>
          <p className="mt-1 text-xs text-slate-500">
            {result.maxScore ? `${result.score} of ${result.maxScore} marked questions correct` : "No questions could be marked automatically"}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-slate-500">Practice pass mark</p>
          <p className={cn("mt-1 text-3xl font-bold", passed ? "text-green-700" : "text-amber-700")}>{result.passMark}%</p>
          <p className="mt-1 text-xs text-slate-500">{result.percentage === null ? "Not marked" : passed ? "You reached the practice pass mark" : "Below the practice pass mark"}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-slate-500">Time taken</p>
          <p className="mt-1 text-3xl font-bold text-navy-900">{formatDuration(result.timeTakenSeconds)}</p>
          <p className="mt-1 text-xs text-slate-500">
            {result.timeLimitSeconds ? `Time limit ${formatDuration(result.timeLimitSeconds)}` : "Untimed"}
            {result.status === "expired" ? " · Time ran out before submitting" : ""}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-slate-500">Questions</p>
          <p className="mt-1 text-3xl font-bold text-navy-900">{result.questionCount}</p>
          <p className="mt-1 text-xs text-slate-500">
            {result.questions.filter((q) => !q.answered).length} unanswered · {result.questions.filter((q) => q.answer?.flagged).length} flagged
          </p>
        </Card>
      </section>

      {result.topics.length ? (
        <Card>
          <CardHeader title="Score by topic" description={weak.length ? `Topics below 60%: ${weak.map((t) => t.topic).join(", ")}.` : "No topic below 60% in this attempt."} />
          <CardBody>
            <TopicScoreChart data={result.topics.map((t) => ({ topic: t.topic, percentage: t.percentage, correct: t.correct, total: t.total }))} />
          </CardBody>
        </Card>
      ) : null}

      <section className="space-y-4" aria-labelledby="review-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="review-heading" className="text-lg font-semibold text-navy-900">
            Review answers
          </h2>
          <nav aria-label="Filter questions" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={f.key === "all" ? `/exams/attempts/${attemptId}` : `/exams/attempts/${attemptId}?show=${f.key}`}
                aria-current={filter === f.key ? "page" : undefined}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  filter === f.key ? "border-navy-800 bg-navy-800 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50",
                )}
              >
                {f.label}
              </Link>
            ))}
          </nav>
        </div>
        {shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No questions match this filter.</p>
        ) : (
          shown.map((q) => <ReviewCard key={q.id} q={q} own={result.isOwn} />)
        )}
      </section>

      <div className="flex flex-wrap gap-3">
        <LinkButton href="/exams" variant="accent">
          Take another practice exam
        </LinkButton>
        <LinkButton href="/learn" variant="secondary">
          Revise in the learning centre
        </LinkButton>
      </div>
    </div>
  );
}
