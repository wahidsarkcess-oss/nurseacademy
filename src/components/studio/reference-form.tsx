"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { REFERENCE_CATEGORIES, REFERENCE_CATEGORY_LABELS, slugify, type ReferenceTableInput } from "@/lib/validation/studio";
import { saveReferenceAction } from "@/server/actions/library";

const EMPTY: ReferenceTableInput = {
  title: "", slug: "", category: "vital_signs", subcategory: "", summary: "", entries: [{ name: "", value: "", unit: "", note: "" }],
  population: "", source: "", sourceUrl: "", reviewedOn: "", caution: "", isFree: true,
};

/** Administrators edit a reference table: its rows, where the values come from, and when they were checked. */
export function ReferenceForm({ referenceId, initial }: { referenceId?: string; initial?: ReferenceTableInput }) {
  const [v, setV] = useState<ReferenceTableInput>(initial ?? EMPTY);
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();

  function set<K extends keyof ReferenceTableInput>(key: K, value: ReferenceTableInput[K]) {
    setV((prev) => ({ ...prev, [key]: value }));
  }
  function updateRow(i: number, patch: Partial<ReferenceTableInput["entries"][number]>) {
    set("entries", v.entries.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError("");
    start(async () => {
      const res = await saveReferenceAction({ referenceId: referenceId ?? null, reference: v });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        return;
      }
      show(res.message ?? "Saved.", "success");
      if (!referenceId && res.data?.id) router.push(`/studio/references/${res.data.id}`);
      else router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Title" htmlFor="ref-title" error={errors.title}>
          <Input id="ref-title" value={v.title} maxLength={160} onChange={(e) => { set("title", e.target.value); if (!slugTouched) set("slug", slugify(e.target.value)); }} />
        </Field>
        <Field label="Web address" htmlFor="ref-slug" error={errors.slug} hint={`Students open it at /references/${v.slug || "…"}`}>
          <Input id="ref-slug" value={v.slug} maxLength={80} onChange={(e) => { setSlugTouched(true); set("slug", e.target.value); }} />
        </Field>
        <Field label="Category" htmlFor="ref-category" error={errors.category}>
          <Select id="ref-category" value={v.category} onChange={(e) => set("category", e.target.value as ReferenceTableInput["category"])}>
            {REFERENCE_CATEGORIES.map((c) => <option key={c} value={c}>{REFERENCE_CATEGORY_LABELS[c]}</option>)}
          </Select>
        </Field>
        <Field label="Subcategory (optional)" htmlFor="ref-sub" error={errors.subcategory}>
          <Input id="ref-sub" value={v.subcategory} maxLength={80} onChange={(e) => set("subcategory", e.target.value)} />
        </Field>
      </div>
      <Field label="Summary (optional)" htmlFor="ref-summary" error={errors.summary}>
        <Textarea id="ref-summary" rows={2} value={v.summary} maxLength={1000} onChange={(e) => set("summary", e.target.value)} />
      </Field>
      <Field label="Who the values apply to (optional)" htmlFor="ref-population" error={errors.population} hint="For example: adults at rest.">
        <Input id="ref-population" value={v.population} maxLength={200} onChange={(e) => set("population", e.target.value)} />
      </Field>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">Rows</legend>
        {errors.entries ? <p className="text-sm text-red-700">{errors.entries}</p> : null}
        {v.entries.map((r, i) => (
          <div key={i} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1.5fr_1fr_6rem_1.5fr_auto]">
            {(
              [
                ["name", "Name", 200],
                ["value", "Value or range", 500],
                ["unit", "Unit", 60],
                ["note", "Note (optional)", 500],
              ] as const
            ).map(([key, label, max]) => (
              <div key={key}>
                <label htmlFor={`ref-row-${i}-${key}`} className="sr-only">{label}, row {i + 1}</label>
                <Input id={`ref-row-${i}-${key}`} placeholder={label} value={r[key]} maxLength={max} onChange={(e) => updateRow(i, { [key]: e.target.value })} />
              </div>
            ))}
            <Button variant="ghost" size="sm" aria-label={`Remove row ${i + 1}`} icon={<Trash2 className="size-4" />} onClick={() => set("entries", v.entries.filter((_, j) => j !== i))} />
          </div>
        ))}
        {v.entries.length < 200 ? (
          <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} onClick={() => set("entries", [...v.entries, { name: "", value: "", unit: "", note: "" }])}>
            Add row
          </Button>
        ) : null}
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Source" htmlFor="ref-source" error={errors.source} hint="The book, guideline or lab manual these values come from.">
          <Input id="ref-source" value={v.source} maxLength={300} onChange={(e) => set("source", e.target.value)} />
        </Field>
        <Field label="Source link (optional)" htmlFor="ref-source-url" error={errors.sourceUrl}>
          <Input id="ref-source-url" value={v.sourceUrl} maxLength={500} placeholder="https://" onChange={(e) => set("sourceUrl", e.target.value)} />
        </Field>
        <Field
          label="Date a qualified reviewer checked it"
          htmlFor="ref-reviewed"
          error={errors.reviewedOn}
          hint="Leave empty until a qualified nurse, pharmacist or lab scientist has checked every value. Students see “Not yet reviewed” until then."
        >
          <Input id="ref-reviewed" type="date" value={v.reviewedOn} onChange={(e) => set("reviewedOn", e.target.value)} />
        </Field>
        <Field label="Caution shown to students (optional)" htmlFor="ref-caution" error={errors.caution}>
          <Textarea id="ref-caution" rows={2} value={v.caution} maxLength={1000} onChange={(e) => set("caution", e.target.value)} />
        </Field>
      </div>
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" className="mt-1" checked={v.isFree} onChange={(e) => set("isFree", e.target.checked)} />
        <span>Included in the free plan.</span>
      </label>
      <Button type="submit" loading={pending}>{referenceId ? "Save table" : "Create table"}</Button>
    </form>
  );
}
