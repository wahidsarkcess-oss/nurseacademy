"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { customExamFormSchema, QUESTION_TYPE_OPTIONS, toCustomExamInput, type CustomExamFormValues } from "@/lib/validation/exams";
import { startExamAction } from "@/server/actions/exams";

export function CustomExamForm({ subjects, totalAvailable }: { subjects: { id: string; title: string; available: number }[]; totalAvailable: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<CustomExamFormValues>({
    resolver: zodResolver(customExamFormSchema),
    defaultValues: {
      subjectId: "",
      difficulty: "",
      questionCount: 10,
      timed: false,
      timeLimitMinutes: 15,
      randomiseOptions: true,
      types: QUESTION_TYPE_OPTIONS.map((t) => t.value),
    },
  });
  const errors = form.formState.errors;
  const subjectId = useWatch({ control: form.control, name: "subjectId" });
  const timed = useWatch({ control: form.control, name: "timed" });
  const available = subjectId ? (subjects.find((s) => s.id === subjectId)?.available ?? 0) : totalAvailable;

  const submit = (values: CustomExamFormValues) =>
    start(async () => {
      setError(null);
      const result = await startExamAction(toCustomExamInput(values));
      if (result.ok && result.data) router.push(`/exams/attempts/${result.data.attemptId}`);
      else if (!result.ok) setError(result.error);
    });

  return (
    <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject" htmlFor="exam-subject" hint={`${available} practice question${available === 1 ? "" : "s"} available to you`}>
          <Select id="exam-subject" {...form.register("subjectId")}>
            <option value="">Mixed: all subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.available})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Difficulty" htmlFor="exam-difficulty">
          <Select id="exam-difficulty" {...form.register("difficulty")}>
            <option value="">Any difficulty</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </Select>
        </Field>
        <Field
          label="Number of questions"
          htmlFor="exam-count"
          error={errors.questionCount?.message}
          hint="If fewer questions match, the exam uses all that match."
        >
          <Input id="exam-count" type="number" min={1} max={100} inputMode="numeric" invalid={Boolean(errors.questionCount)} {...form.register("questionCount", { valueAsNumber: true })} />
        </Field>
        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input type="checkbox" className="size-4 rounded border-slate-300 accent-teal-600" {...form.register("timed")} />
            Timed exam
          </label>
          <Input
            id="exam-minutes"
            type="number"
            min={1}
            max={300}
            inputMode="numeric"
            aria-label="Time limit in minutes"
            disabled={!timed}
            invalid={Boolean(errors.timeLimitMinutes)}
            {...form.register("timeLimitMinutes", { valueAsNumber: true })}
          />
          {errors.timeLimitMinutes ? (
            <p className="text-sm text-red-600" role="alert">
              {errors.timeLimitMinutes.message}
            </p>
          ) : (
            <p className="text-xs text-slate-500">Minutes. When time runs out, your saved answers are submitted.</p>
          )}
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">Question types</legend>
        <div className="flex flex-wrap gap-2">
          {QUESTION_TYPE_OPTIONS.map((t) => (
            <label key={t.value} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-sm has-[:checked]:border-teal-400 has-[:checked]:bg-teal-50">
              <input type="checkbox" value={t.value} className="size-4 accent-teal-600" {...form.register("types")} />
              {t.label}
            </label>
          ))}
        </div>
        {errors.types ? (
          <p className="text-sm text-red-600" role="alert">
            {errors.types.message}
          </p>
        ) : null}
      </fieldset>

      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" className="size-4 accent-teal-600" {...form.register("randomiseOptions")} />
        Shuffle the answer options
      </label>
      <p className="text-xs text-slate-500">Questions are always chosen and ordered at random.</p>

      <Button type="submit" variant="accent" loading={pending} disabled={available === 0} icon={<Play className="size-4" aria-hidden />}>
        Start custom exam
      </Button>
    </form>
  );
}
