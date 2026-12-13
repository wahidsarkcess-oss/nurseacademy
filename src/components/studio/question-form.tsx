"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { DIFFICULTIES, QUESTION_TYPE_LABELS, QUESTION_TYPES, type QuestionInput, type QuestionTypeInput } from "@/lib/validation/studio";
import { saveQuestionAction } from "@/server/actions/studio";
import { linesToList } from "./list-editors";

type Option = QuestionInput["options"][number];

const BLANK: QuestionInput = {
  subjectId: "",
  topic: "",
  type: "single",
  difficulty: "medium",
  stem: "",
  scenario: "",
  isFree: false,
  options: [
    { label: "", correct: true },
    { label: "", correct: false },
    { label: "", correct: false },
    { label: "", correct: false },
  ],
  acceptedAnswers: [],
  explanation: "",
};

/** Writes or edits one exam question with its options and answer key. */
export function QuestionForm({
  questionId,
  subjects,
  initial,
  canChangeFree,
}: {
  questionId?: string;
  subjects: { id: string; title: string }[];
  initial: Partial<QuestionInput>;
  canChangeFree: boolean;
}) {
  const [v, setV] = useState<QuestionInput>({ ...BLANK, ...initial });
  const [accepted, setAccepted] = useState((initial.acceptedAnswers ?? []).join("\n"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();
  const single = v.type !== "multiple";

  function set<K extends keyof QuestionInput>(key: K, value: QuestionInput[K]) {
    setV((prev) => ({ ...prev, [key]: value }));
  }

  function setOptions(options: Option[]) {
    set("options", options);
  }

  function changeType(type: QuestionTypeInput) {
    setV((prev) => {
      let options = prev.options;
      if (type === "true_false") {
        const correctIsFalse = prev.type === "true_false" && prev.options[1]?.correct;
        options = [
          { id: prev.type === "true_false" ? prev.options[0]?.id : undefined, label: "True", correct: !correctIsFalse },
          { id: prev.type === "true_false" ? prev.options[1]?.id : undefined, label: "False", correct: Boolean(correctIsFalse) },
        ];
      } else if (prev.type === "true_false" || (type !== "short_answer" && options.length < 2)) {
        options = BLANK.options;
      }
      if (type !== "multiple" && options.filter((o) => o.correct).length > 1) {
        let seen = false;
        options = options.map((o) => {
          if (o.correct && !seen) return (seen = true), o;
          return { ...o, correct: false };
        });
      }
      return { ...prev, type, options };
    });
  }

  function markCorrect(i: number, checked: boolean) {
    setOptions(v.options.map((o, j) => (single ? { ...o, correct: j === i } : j === i ? { ...o, correct: checked } : o)));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError("");
    const question: QuestionInput = {
      ...v,
      options: v.type === "short_answer" ? [] : v.options,
      acceptedAnswers: v.type === "short_answer" ? linesToList(accepted) : [],
      scenario: v.type === "scenario" ? v.scenario : "",
    };
    start(async () => {
      const res = await saveQuestionAction({ questionId: questionId ?? null, question });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        return;
      }
      show(res.message ?? "Saved.", "success");
      if (!questionId && res.data?.id) router.push(`/studio/questions/${res.data.id}`);
      else router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Subject" htmlFor="q-subject" error={errors.subjectId}>
          <Select id="q-subject" value={v.subjectId} onChange={(e) => set("subjectId", e.target.value)}>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </Select>
        </Field>
        <Field label="Topic (optional)" htmlFor="q-topic" error={errors.topic}>
          <Input id="q-topic" value={v.topic} maxLength={160} onChange={(e) => set("topic", e.target.value)} />
        </Field>
        <Field label="Question type" htmlFor="q-type">
          <Select id="q-type" value={v.type} onChange={(e) => changeType(e.target.value as QuestionTypeInput)}>
            {QUESTION_TYPES.map((t) => <option key={t} value={t}>{QUESTION_TYPE_LABELS[t]}</option>)}
          </Select>
        </Field>
        <Field label="Difficulty" htmlFor="q-difficulty">
          <Select id="q-difficulty" value={v.difficulty} onChange={(e) => set("difficulty", e.target.value as QuestionInput["difficulty"])}>
            {DIFFICULTIES.map((d) => <option key={d} value={d}>{d[0].toUpperCase() + d.slice(1)}</option>)}
          </Select>
        </Field>
      </div>

      {v.type === "scenario" ? (
        <Field label="Clinical scenario" htmlFor="q-scenario" error={errors.scenario} hint="The patient situation the student reads before the question.">
          <Textarea id="q-scenario" rows={4} value={v.scenario} maxLength={4000} invalid={!!errors.scenario} onChange={(e) => set("scenario", e.target.value)} />
        </Field>
      ) : null}

      <Field label="Question" htmlFor="q-stem" error={errors.stem}>
        <Textarea id="q-stem" rows={3} value={v.stem} maxLength={4000} invalid={!!errors.stem} onChange={(e) => set("stem", e.target.value)} />
      </Field>

      {v.type === "short_answer" ? (
        <Field label="Accepted answers" htmlFor="q-accepted" error={errors.acceptedAnswers} hint="One per line. Marking ignores capital letters, punctuation and extra spaces.">
          <Textarea id="q-accepted" rows={3} value={accepted} invalid={!!errors.acceptedAnswers} onChange={(e) => setAccepted(e.target.value)} />
        </Field>
      ) : (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700">Options</legend>
          <p className="text-xs text-slate-500">{single ? "Mark the one correct option." : "Tick every correct option."}</p>
          {errors.options ? <p className="text-sm text-red-700">{errors.options}</p> : null}
          {v.options.map((o, i) => (
            <div key={o.id ?? `new-${i}`} className="flex items-center gap-2">
              <input
                type={single ? "radio" : "checkbox"}
                name="correct"
                aria-label={`Option ${i + 1} is correct`}
                checked={o.correct}
                onChange={(e) => markCorrect(i, e.target.checked)}
                className="size-4"
              />
              <label htmlFor={`q-opt-${i}`} className="sr-only">Option {i + 1}</label>
              <Input
                id={`q-opt-${i}`}
                value={o.label}
                maxLength={1000}
                readOnly={v.type === "true_false"}
                onChange={(e) => setOptions(v.options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
              />
              {v.type !== "true_false" ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove option ${i + 1}`}
                  icon={<Trash2 className="size-4" />}
                  disabled={v.options.length <= 2}
                  onClick={() => setOptions(v.options.filter((_, j) => j !== i))}
                />
              ) : null}
            </div>
          ))}
          {v.type !== "true_false" && v.options.length < 8 ? (
            <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} onClick={() => setOptions([...v.options, { label: "", correct: false }])}>
              Add option
            </Button>
          ) : null}
        </fieldset>
      )}

      <Field label="Explanation" htmlFor="q-explanation" error={errors.explanation} hint="Shown to the student after they answer. Explain why the answer is right.">
        <Textarea id="q-explanation" rows={3} value={v.explanation} maxLength={4000} onChange={(e) => set("explanation", e.target.value)} />
      </Field>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={v.isFree} disabled={!canChangeFree} onChange={(e) => set("isFree", e.target.checked)} />
        <span>
          Free plan question
          <span className="block text-xs text-slate-500">{canChangeFree ? "Students on the free plan can get it in practice exams." : "Only administrators can change which plan a question belongs to."}</span>
        </span>
      </label>

      <Button type="submit" loading={pending}>{questionId ? "Save question" : "Add question"}</Button>
    </form>
  );
}
