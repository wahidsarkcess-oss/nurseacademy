"use client";

import { useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Eye, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { recordPracticeAction } from "@/server/actions/skills";
import type { SkillStep } from "@/server/services/skills";

/**
 * Walks through the procedure one step at a time. The student says what
 * they think the reason is, then reveals the rationale. Finishing records one
 * practice run.
 */
export function PracticeMode({ skillId, steps, initialCount }: { skillId: string; steps: SkillStep[]; initialCount: number }) {
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [finished, setFinished] = useState(false);
  const [count, setCount] = useState(initialCount);
  const [pending, start] = useTransition();
  const toast = useToast();

  if (steps.length === 0) return <p className="text-sm text-slate-600">This skill has no steps to practise yet.</p>;

  function restart() {
    setIndex(0);
    setRevealed(false);
    setFinished(false);
    setStarted(true);
  }

  function finish() {
    start(async () => {
      const result = await recordPracticeAction(skillId);
      if (result.ok) {
        setCount(result.data?.practiceCount ?? count + 1);
        setFinished(true);
        toast.show("Practice run recorded.", "success");
      } else toast.show(result.error, "error");
    });
  }

  if (!started) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-700">
          Go through the procedure one step at a time. Before revealing each rationale, say out loud why the step matters. Practise
          with a manikin or in a skills lab where you can.
        </p>
        <p className="text-xs text-slate-500">
          {count ? `You have finished ${count} practice ${count === 1 ? "run" : "runs"}.` : "You have not finished a practice run yet."}
        </p>
        <Button onClick={restart}>Start practice</Button>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="space-y-3">
        <p className="text-sm font-medium text-green-800">Well done. You finished all {steps.length} steps.</p>
        <p className="text-xs text-slate-500">Practice runs finished: {count}</p>
        <Button variant="secondary" icon={<RotateCcw className="size-4" aria-hidden />} onClick={restart}>
          Practise again
        </Button>
      </div>
    );
  }

  const step = steps[index]!;
  const last = index === steps.length - 1;
  return (
    <div className="space-y-4">
      <ProgressBar value={((index + 1) / steps.length) * 100} label={`Step ${index + 1} of ${steps.length}`} />
      <p className="text-xs font-medium uppercase tracking-wide text-teal-700">
        Step {index + 1} of {steps.length}
      </p>
      <p className="text-base text-navy-900" aria-live="polite">
        {step.step}
      </p>
      {revealed ? (
        <div className="rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-900">
          <span className="font-semibold">Why: </span>
          {step.rationale}
        </div>
      ) : (
        <Button variant="secondary" size="sm" icon={<Eye className="size-4" aria-hidden />} onClick={() => setRevealed(true)}>
          Show the rationale
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="ghost"
          icon={<ArrowLeft className="size-4" aria-hidden />}
          disabled={index === 0}
          onClick={() => {
            setIndex(index - 1);
            setRevealed(false);
          }}
        >
          Back
        </Button>
        {last ? (
          <Button onClick={finish} loading={pending}>
            Finish practice
          </Button>
        ) : (
          <Button
            icon={<ArrowRight className="size-4" aria-hidden />}
            onClick={() => {
              setIndex(index + 1);
              setRevealed(false);
            }}
          >
            Next step
          </Button>
        )}
      </div>
    </div>
  );
}
