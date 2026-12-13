"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { percentage } from "@/lib/stats";
import type { CatalogueSubject } from "@/server/services/learning";

type Filter = "all" | "mine" | "in_progress" | "completed";

export function CatalogueBrowser({ subjects }: { subjects: CatalogueSubject[] }) {
  const [text, setText] = useState("");
  const [category, setCategory] = useState("all");
  const [filter, setFilter] = useState<Filter>("all");
  const categories = useMemo(() => [...new Set(subjects.map((s) => s.category))].sort(), [subjects]);

  const visible = subjects.filter((s) => {
    const q = text.trim().toLowerCase();
    if (q && !`${s.title} ${s.code} ${s.summary} ${s.category}`.toLowerCase().includes(q)) return false;
    if (category !== "all" && s.category !== category) return false;
    if (filter === "mine" && !s.enrolled) return false;
    if (filter === "in_progress" && !(s.completed > 0 && s.completed < s.lessons)) return false;
    if (filter === "completed" && !(s.lessons > 0 && s.completed === s.lessons)) return false;
    return true;
  });

  const groups = new Map<string, CatalogueSubject[]>();
  for (const s of visible) {
    const key = s.level ? `${s.programme ?? "Programme"} · ${s.level}${s.semester ? ` · ${s.semester}` : ""}` : "Other subjects";
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div>
          <label htmlFor="subject-filter" className="sr-only">
            Filter subjects by name
          </label>
          <Input id="subject-filter" type="search" placeholder="Filter subjects" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div>
          <label htmlFor="category-filter" className="sr-only">
            Category
          </label>
          <Select id="category-filter" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="status-filter" className="sr-only">
            Progress
          </label>
          <Select id="status-filter" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            <option value="all">All subjects</option>
            <option value="mine">My subjects</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
          </Select>
        </div>
      </div>
      <p className="text-sm text-slate-500" aria-live="polite">
        Showing {visible.length} of {subjects.length} subjects
      </p>
      {visible.length === 0 ? (
        <EmptyState title="No subjects match" description="Try another word or clear the filters." />
      ) : (
        [...groups.entries()].map(([group, list]) => (
          <section key={group} aria-label={group} className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{group}</h2>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((s) => {
                const pct = percentage(s.completed, s.lessons);
                return (
                  <li key={s.id}>
                    <Card className="relative flex h-full flex-col p-4 transition hover:border-teal-300 hover:shadow-md">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="navy">{s.category}</Badge>
                        {s.isSample ? <SampleBadge /> : null}
                        {s.enrolled ? <Badge tone="teal">My subject</Badge> : null}
                      </div>
                      <h3 className="mt-3 font-semibold text-navy-900">
                        <Link href={`/learn/${s.slug}`} className="after:absolute after:inset-0 focus:outline-none focus-visible:underline">
                          <span className="relative">{s.title}</span>
                        </Link>
                      </h3>
                      {s.code ? <p className="text-xs text-slate-400">{s.code}</p> : null}
                      <p className="mt-2 line-clamp-3 flex-1 text-sm text-slate-600">{s.summary}</p>
                      <div className="mt-4">
                        {s.lessons > 0 ? (
                          <>
                            <ProgressBar value={pct} label={`${s.title} progress`} />
                            <p className="mt-1 text-xs text-slate-500">
                              {s.completed} of {s.lessons} lessons complete
                            </p>
                          </>
                        ) : (
                          <p className="text-xs text-slate-500">Lessons for this subject are not published yet.</p>
                        )}
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
