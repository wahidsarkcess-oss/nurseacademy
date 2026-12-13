"use client";

import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import type { SkillQuizItem } from "@/server/services/skills";

/** A short self-check quiz. Answers are checked in the browser and nothing is saved. */
export function SkillQuiz({ items }: { items: SkillQuizItem[] }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => items.map(() => null));
  const [checked, setChecked] = useState(false);
  if (items.length === 0) return <p className="text-sm text-slate-600">No revision questions for this skill yet.</p>;
  const score = answers.filter((a, i) => a === items[i]!.answer).length;

  return (
    <div className="space-y-5">
      {items.map((q, qi) => (
        <fieldset key={qi} className="space-y-2">
          <legend className="text-sm font-medium text-navy-900">
            {qi + 1}. {q.question}
          </legend>
          <div className="space-y-1">
            {q.options.map((o, oi) => {
              const id = `quiz-${qi}-${oi}`;
              const isRight = checked && oi === q.answer;
              const isWrong = checked && answers[qi] === oi && oi !== q.answer;
              return (
                <label
                  key={oi}
                  htmlFor={id}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm",
                    isRight ? "border-green-300 bg-green-50" : isWrong ? "border-red-300 bg-red-50" : "border-slate-200",
                  )}
                >
                  <input
                    id={id}
                    type="radio"
                    name={`quiz-${qi}`}
                    className="accent-teal-600"
                    checked={answers[qi] === oi}
                    disabled={checked}
                    onChange={() => setAnswers(answers.map((a, i) => (i === qi ? oi : a)))}
                  />
                  <span className="flex-1">{o}</span>
                  {isRight ? <CheckCircle2 className="size-4 text-green-700" aria-label="Correct answer" /> : null}
                  {isWrong ? <XCircle className="size-4 text-red-700" aria-label="Your answer, incorrect" /> : null}
                </label>
              );
            })}
          </div>
          {checked ? <p className="text-sm text-slate-700">{q.explanation}</p> : null}
        </fieldset>
      ))}
      {checked ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold text-navy-900" aria-live="polite">
            You got {score} of {items.length} right.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              setAnswers(items.map(() => null));
              setChecked(false);
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        <Button onClick={() => setChecked(true)} disabled={answers.some((a) => a === null)}>
          Check my answers
        </Button>
      )}
    </div>
  );
}
