"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import type { ReferenceInput } from "@/lib/validation/studio";

/** Rows of two fields each, such as a term and its definition. */
export function PairListEditor<K1 extends string, K2 extends string>({
  idPrefix,
  legend,
  items,
  onChange,
  first,
  second,
  addLabel,
  max,
}: {
  idPrefix: string;
  legend: string;
  items: Record<K1 | K2, string>[];
  onChange: (items: Record<K1 | K2, string>[]) => void;
  first: { key: K1; label: string; max: number };
  second: { key: K2; label: string; max: number };
  addLabel: string;
  max: number;
}) {
  function update(i: number, key: K1 | K2, value: string) {
    onChange(items.map((it, j) => (j === i ? { ...it, [key]: value } : it)));
  }
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium text-slate-700">{legend}</legend>
      {items.map((it, i) => (
        <div key={i} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[14rem_1fr_auto]">
          <div>
            <label htmlFor={`${idPrefix}-${i}-a`} className="sr-only">{first.label} {i + 1}</label>
            <Input id={`${idPrefix}-${i}-a`} placeholder={first.label} value={it[first.key]} maxLength={first.max} onChange={(e) => update(i, first.key, e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-${i}-b`} className="sr-only">{second.label} {i + 1}</label>
            <Textarea id={`${idPrefix}-${i}-b`} placeholder={second.label} rows={2} value={it[second.key]} maxLength={second.max} onChange={(e) => update(i, second.key, e.target.value)} />
          </div>
          <Button variant="ghost" size="sm" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove ${first.label.toLowerCase()} ${i + 1}`} icon={<Trash2 className="size-4" />} />
        </div>
      ))}
      {items.length < max ? (
        <Button
          variant="secondary"
          size="sm"
          icon={<Plus className="size-4" />}
          onClick={() => onChange([...items, { [first.key]: "", [second.key]: "" } as Record<K1 | K2, string>])}
        >
          {addLabel}
        </Button>
      ) : null}
    </fieldset>
  );
}

/** Sources with a title, publisher, year and an optional https link. */
export function ReferencesEditor({ idPrefix, items, onChange, error }: { idPrefix: string; items: ReferenceInput[]; onChange: (r: ReferenceInput[]) => void; error?: string }) {
  function update(i: number, patch: Partial<ReferenceInput>) {
    onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  }
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium text-slate-700">References</legend>
      <p className="text-xs text-slate-500">Name the source for the facts in this content, so students and reviewers can check them.</p>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {items.map((r, i) => (
        <div key={i} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_6rem_2fr_auto]">
          {(
            [
              ["title", "Title", 300],
              ["publisher", "Publisher or author", 200],
              ["year", "Year", 10],
              ["url", "Link (https://, optional)", 500],
            ] as const
          ).map(([key, label, max]) => (
            <div key={key}>
              <label htmlFor={`${idPrefix}-${i}-${key}`} className="sr-only">{label} {i + 1}</label>
              <Input id={`${idPrefix}-${i}-${key}`} placeholder={label} value={r[key]} maxLength={max} onChange={(e) => update(i, { [key]: e.target.value })} />
            </div>
          ))}
          <Button variant="ghost" size="sm" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove reference ${i + 1}`} icon={<Trash2 className="size-4" />} />
        </div>
      ))}
      {items.length < 30 ? (
        <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} onClick={() => onChange([...items, { title: "", publisher: "", year: "", url: "" }])}>
          Add reference
        </Button>
      ) : null}
    </fieldset>
  );
}

/** One item per line, for lists such as learning objectives. */
export function linesToList(text: string): string[] {
  return text.split("\n").map((l) => l.trim()).filter(Boolean);
}
