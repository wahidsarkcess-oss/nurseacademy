"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { createDeckAction, updateDeckAction } from "@/server/actions/flashcards";

type Initial = { deckId: string; title: string; description: string; subjectId: string | null };

/** Creates a personal deck, or edits one when `initial` is given. */
export function DeckForm({
  subjects,
  initial,
  onDone,
}: {
  subjects: { id: string; title: string }[];
  initial?: Initial;
  onDone?: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const prefix = initial ? "edit-deck" : "new-deck";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError("");
    start(async () => {
      const payload = { title, description, subjectId: subjectId || null };
      const result = initial
        ? await updateDeckAction({ ...payload, deckId: initial.deckId })
        : await createDeckAction(payload);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        return;
      }
      toast.show(result.message ?? "Saved.", "success");
      if (!initial && result.data && "id" in result.data) {
        router.push(`/flashcards/${result.data.id}`);
      } else {
        router.refresh();
        onDone?.();
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <Field label="Title" htmlFor={`${prefix}-title`} error={errors.title}>
        <Input id={`${prefix}-title`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required invalid={!!errors.title} />
      </Field>
      <Field label="Subject (optional)" htmlFor={`${prefix}-subject`} error={errors.subjectId}>
        <Select id={`${prefix}-subject`} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
          <option value="">No subject</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.title}</option>
          ))}
        </Select>
      </Field>
      <Field label="Description (optional)" htmlFor={`${prefix}-description`} error={errors.description}>
        <Textarea id={`${prefix}-description`} value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={1000} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" loading={pending}>{initial ? "Save deck" : "Create deck"}</Button>
        {onDone ? <Button variant="secondary" onClick={onDone} disabled={pending}>Cancel</Button> : null}
      </div>
    </form>
  );
}
