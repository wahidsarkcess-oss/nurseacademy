"use client";

import Link from "next/link";
import { useState } from "react";
import { Lock } from "lucide-react";
import { SampleBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import type { ReferenceCategory, ReferenceListItem } from "@/server/services/references";

const LABELS: Record<ReferenceCategory, string> = {
  vital_signs: "Vital signs",
  laboratory: "Laboratory values",
  terminology: "Medical terminology",
  medication: "Medication education",
};
const ORDER: ReferenceCategory[] = ["vital_signs", "laboratory", "terminology", "medication"];

export function ReferenceBrowser({ items, initialQuery = "", initialCategory = "all" }: { items: ReferenceListItem[]; initialQuery?: string; initialCategory?: string }) {
  const [text, setText] = useState(initialQuery);
  const [category, setCategory] = useState(ORDER.includes(initialCategory as ReferenceCategory) ? initialCategory : "all");
  const q = text.trim().toLowerCase();
  const visible = items.filter(
    (i) =>
      (category === "all" || i.category === category) &&
      (!q || `${i.title} ${i.subcategory} ${i.summary} ${i.searchText}`.toLowerCase().includes(q)),
  );

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <label htmlFor="reference-search" className="sr-only">
            Search the reference library
          </label>
          <Input
            id="reference-search"
            type="search"
            placeholder="Search, for example potassium, tachy- or insulin"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="reference-category" className="sr-only">
            Category
          </label>
          <Select id="reference-category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {ORDER.map((c) => (
              <option key={c} value={c}>
                {LABELS[c]}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <p className="text-sm text-slate-500" aria-live="polite">
        {visible.length} {visible.length === 1 ? "table" : "tables"} found
      </p>
      {visible.length === 0 ? (
        <EmptyState title="Nothing matches" description="Try another word or choose all categories." />
      ) : (
        ORDER.filter((c) => visible.some((v) => v.category === c)).map((c) => (
          <section key={c} aria-labelledby={`cat-${c}`} className="space-y-3">
            <h2 id={`cat-${c}`} className="text-lg font-semibold text-navy-900">
              {LABELS[c]}
            </h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {visible
                .filter((v) => v.category === c)
                .map((v) => (
                  <li key={v.id}>
                    <Link
                      href={`/references/${v.slug}`}
                      className="flex h-full flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-teal-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-teal-600"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium uppercase tracking-wide text-teal-700">{v.subcategory}</span>
                        {v.isSample ? <SampleBadge /> : null}
                      </div>
                      <div className="flex items-start gap-2">
                        {v.locked ? <Lock className="mt-1 size-4 shrink-0 text-slate-400" aria-label="Student Pro table" /> : null}
                        <h3 className="font-semibold text-navy-900">{v.title}</h3>
                      </div>
                      <p className="text-sm text-slate-600">{v.summary}</p>
                      {v.locked ? <p className="mt-auto text-xs text-slate-500">Part of Student Pro</p> : null}
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
