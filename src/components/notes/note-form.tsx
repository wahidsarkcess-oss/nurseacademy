"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { createNoteAction, saveNoteAction } from "@/server/actions/notes";

type Subject = { id: string; title: string };
type Existing = { id: string; revision: number; title: string; body: string; subjectId: string | null; fromLesson: boolean };

/** Writes a new note, or edits one when `note` is given. */
export function NoteForm({ subjects, note, onDone }: { subjects: Subject[]; note?: Existing; onDone?: () => void }) {
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const [subjectId, setSubjectId] = useState(note?.subjectId ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const prefix = note ? `note-${note.id}` : "new-note";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError("");
    start(async () => {
      const payload = { title, body, subjectId: subjectId || null };
      const result = note
        ? await saveNoteAction({ ...payload, id: note.id, revision: note.revision })
        : await createNoteAction(payload);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        return;
      }
      toast.show(result.message ?? "Saved.", "success");
      if (!note) {
        setTitle("");
        setBody("");
      }
      router.refresh();
      onDone?.();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <Field label="Title" htmlFor={`${prefix}-title`} error={errors.title}>
        <Input id={`${prefix}-title`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} invalid={!!errors.title} />
      </Field>
      {note?.fromLesson ? (
        <p className="text-xs text-slate-500">This note belongs to a lesson, so it stays with that lesson&apos;s subject.</p>
      ) : (
        <Field label="Subject (optional)" htmlFor={`${prefix}-subject`} error={errors.subjectId}>
          <Select id={`${prefix}-subject`} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">No subject</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.title}</option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Note" htmlFor={`${prefix}-body`} error={errors.body}>
        <Textarea id={`${prefix}-body`} value={body} onChange={(e) => setBody(e.target.value)} rows={note ? 6 : 4} maxLength={20000} invalid={!!errors.body} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" loading={pending}>{note ? "Save note" : "Add note"}</Button>
        {onDone ? <Button variant="secondary" onClick={onDone} disabled={pending}>Cancel</Button> : null}
      </div>
    </form>
  );
}
