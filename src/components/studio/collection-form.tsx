"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import type { CollectionInput } from "@/lib/validation/studio";
import { saveCollectionAction } from "@/server/actions/library";

const EMPTY: CollectionInput = { title: "", description: "", subjectId: "", isFree: false, cards: [{ front: "", back: "" }] };

/** Writes or edits one of the platform's own flashcard collections. */
export function CollectionForm({
  collectionId,
  initial,
  subjects,
  isAdmin,
}: {
  collectionId?: string;
  initial?: CollectionInput;
  subjects: { id: string; title: string }[];
  isAdmin: boolean;
}) {
  const [v, setV] = useState<CollectionInput>(initial ?? EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();

  function set<K extends keyof CollectionInput>(key: K, value: CollectionInput[K]) {
    setV((prev) => ({ ...prev, [key]: value }));
  }
  function updateCard(i: number, patch: Partial<CollectionInput["cards"][number]>) {
    set("cards", v.cards.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError("");
    start(async () => {
      const res = await saveCollectionAction({ collectionId: collectionId ?? null, collection: v });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        return;
      }
      show(res.message ?? "Saved.", "success");
      if (!collectionId && res.data?.id) router.push(`/studio/decks/${res.data.id}`);
      else router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Title" htmlFor="deck-title" error={errors.title}>
          <Input id="deck-title" value={v.title} maxLength={160} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Field label="Subject (optional)" htmlFor="deck-subject" error={errors.subjectId}>
          <Select id="deck-subject" value={v.subjectId} onChange={(e) => set("subjectId", e.target.value)}>
            <option value="">No subject</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Description (optional)" htmlFor="deck-description" error={errors.description}>
        <Textarea id="deck-description" rows={2} value={v.description} maxLength={1000} onChange={(e) => set("description", e.target.value)} />
      </Field>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">Cards ({v.cards.length})</legend>
        <p className="text-xs text-slate-500">Cards you keep keep their students&apos; review history. Removed cards are deleted from every student&apos;s reviews.</p>
        {errors.cards ? <p className="text-sm text-red-700">{errors.cards}</p> : null}
        {v.cards.map((c, i) => (
          <div key={c.id ?? `new-${i}`} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_1fr_auto]">
            <div>
              <label htmlFor={`card-${i}-front`} className="sr-only">Front of card {i + 1}</label>
              <Textarea id={`card-${i}-front`} rows={2} placeholder="Front (question or term)" value={c.front} maxLength={2000} onChange={(e) => updateCard(i, { front: e.target.value })} />
            </div>
            <div>
              <label htmlFor={`card-${i}-back`} className="sr-only">Back of card {i + 1}</label>
              <Textarea id={`card-${i}-back`} rows={2} placeholder="Back (answer)" value={c.back} maxLength={4000} onChange={(e) => updateCard(i, { back: e.target.value })} />
            </div>
            <Button variant="ghost" size="sm" aria-label={`Remove card ${i + 1}`} icon={<Trash2 className="size-4" />} onClick={() => set("cards", v.cards.filter((_, j) => j !== i))} />
          </div>
        ))}
        {v.cards.length < 500 ? (
          <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} onClick={() => set("cards", [...v.cards, { front: "", back: "" }])}>
            Add card
          </Button>
        ) : null}
      </fieldset>
      {isAdmin ? (
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-1" checked={v.isFree} onChange={(e) => set("isFree", e.target.checked)} />
          <span>Included in the free plan.</span>
        </label>
      ) : null}
      <Button type="submit" loading={pending}>{collectionId ? "Save collection" : "Create collection"}</Button>
    </form>
  );
}
