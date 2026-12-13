"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { slugify, type SubjectInput } from "@/lib/validation/studio";
import { createSubjectAction, updateSubjectAction } from "@/server/actions/studio";
import { linesToList, ReferencesEditor } from "./list-editors";

const EMPTY: SubjectInput = { title: "", slug: "", code: "", category: "Core nursing", summary: "", overview: "", objectives: [], isFree: false, references: [] };

/** Creates a subject (administrators) or edits one. */
export function SubjectForm({ subjectId, initial, canChangeFree }: { subjectId?: string; initial?: SubjectInput; canChangeFree: boolean }) {
  const [v, setV] = useState<SubjectInput>(initial ?? EMPTY);
  const [objectives, setObjectives] = useState((initial?.objectives ?? []).join("\n"));
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  function set<K extends keyof SubjectInput>(key: K, value: SubjectInput[K]) {
    setV((prev) => ({ ...prev, [key]: value }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError("");
    const subject = { ...v, objectives: linesToList(objectives) };
    start(async () => {
      const res = subjectId ? await updateSubjectAction({ subjectId, subject }) : await createSubjectAction(subject);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        return;
      }
      toast.show(res.message ?? "Saved.", "success");
      if (!subjectId && res.data && typeof res.data === "object" && "id" in res.data) router.push(`/studio/subjects/${(res.data as { id: string }).id}`);
      else router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Title" htmlFor="subject-title" error={errors.title}>
          <Input
            id="subject-title"
            value={v.title}
            maxLength={160}
            invalid={!!errors.title}
            onChange={(e) => {
              set("title", e.target.value);
              if (!slugTouched) set("slug", slugify(e.target.value));
            }}
          />
        </Field>
        <Field label="Web address" htmlFor="subject-slug" error={errors.slug} hint={`Students open it at /learn/${v.slug || "…"}`}>
          <Input id="subject-slug" value={v.slug} maxLength={80} invalid={!!errors.slug} onChange={(e) => { setSlugTouched(true); set("slug", e.target.value); }} />
        </Field>
        <Field label="Category" htmlFor="subject-category" error={errors.category}>
          <Input id="subject-category" value={v.category} maxLength={80} invalid={!!errors.category} onChange={(e) => set("category", e.target.value)} />
        </Field>
        <Field label="Course code (optional)" htmlFor="subject-code" error={errors.code} hint="Your institution's own code. Leave empty if unsure.">
          <Input id="subject-code" value={v.code} maxLength={32} onChange={(e) => set("code", e.target.value)} />
        </Field>
      </div>
      <Field label="Summary" htmlFor="subject-summary" error={errors.summary} hint="One or two sentences shown on the subject card.">
        <Textarea id="subject-summary" rows={2} value={v.summary} maxLength={500} onChange={(e) => set("summary", e.target.value)} />
      </Field>
      <Field label="Overview" htmlFor="subject-overview" error={errors.overview}>
        <Textarea id="subject-overview" rows={5} value={v.overview} maxLength={10000} onChange={(e) => set("overview", e.target.value)} />
      </Field>
      <Field label="Learning objectives" htmlFor="subject-objectives" error={errors.objectives} hint="One objective per line.">
        <Textarea id="subject-objectives" rows={5} value={objectives} onChange={(e) => setObjectives(e.target.value)} />
      </Field>
      {canChangeFree ? (
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-1" checked={v.isFree} onChange={(e) => set("isFree", e.target.checked)} />
          <span>Included in the free plan. Free students can open this subject&apos;s free lessons.</span>
        </label>
      ) : null}
      <ReferencesEditor idPrefix="subject-ref" items={v.references} onChange={(r) => set("references", r)} error={errors.references} />
      <Button type="submit" loading={pending}>{subjectId ? "Save subject" : "Create subject"}</Button>
    </form>
  );
}
