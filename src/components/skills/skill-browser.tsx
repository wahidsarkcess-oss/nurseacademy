"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Lock } from "lucide-react";
import { SampleBadge } from "@/components/ui/badge";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import type { SkillListItem } from "@/server/services/skills";
import { CompetencyBadge } from "./competency-badge";

type StatusFilter = "all" | "not_started" | "learning" | "practising" | "self_assessed_competent";

export function SkillBrowser({ skills }: { skills: SkillListItem[] }) {
  const [text, setText] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const categories = useMemo(() => [...new Set(skills.map((s) => s.category))], [skills]);

  const q = text.trim().toLowerCase();
  const visible = skills.filter((s) => {
    if (q && !`${s.title} ${s.category} ${s.purpose}`.toLowerCase().includes(q)) return false;
    if (category !== "all" && s.category !== category) return false;
    if (status === "not_started" && s.status) return false;
    if (status !== "all" && status !== "not_started" && s.status !== status) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div>
          <label htmlFor="skill-filter" className="sr-only">
            Search skills
          </label>
          <Input id="skill-filter" type="search" placeholder="Search skills" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div>
          <label htmlFor="skill-category" className="sr-only">
            Category
          </label>
          <Select id="skill-category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="skill-status" className="sr-only">
            Your progress
          </label>
          <Select id="skill-status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
            <option value="all">Any progress</option>
            <option value="not_started">Not started</option>
            <option value="learning">Learning</option>
            <option value="practising">Practising</option>
            <option value="self_assessed_competent">Self-assessed competent</option>
          </Select>
        </div>
      </div>

      <p className="text-sm text-slate-500" aria-live="polite">
        Showing {visible.length} of {skills.length} skills
      </p>

      {visible.length === 0 ? (
        <EmptyState title="No skills match" description="Try a different search, category or progress filter." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {visible.map((s) => (
            <li key={s.id}>
              <Link
                href={`/skills/${s.slug}`}
                className="flex h-full flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-teal-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-teal-700">{s.category}</span>
                  {s.isSample ? <SampleBadge /> : null}
                </div>
                <div className="flex items-start gap-2">
                  {s.locked ? <Lock className="mt-1 size-4 shrink-0 text-slate-400" aria-label="Student Pro skill" /> : null}
                  <h3 className="font-semibold text-navy-900">{s.title}</h3>
                </div>
                <p className="line-clamp-2 text-sm text-slate-600">{s.purpose}</p>
                {s.locked ? (
                  <p className="mt-auto text-xs text-slate-500">Part of Student Pro</p>
                ) : (
                  <div className="mt-auto space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CompetencyBadge status={s.status} />
                      {s.practiceCount ? (
                        <span className="text-xs text-slate-500">
                          Practised {s.practiceCount} {s.practiceCount === 1 ? "time" : "times"}
                        </span>
                      ) : null}
                    </div>
                    {s.total ? (
                      <ProgressBar value={Math.round((s.checked / s.total) * 100)} label={`${s.checked} of ${s.total} checklist items ticked`} />
                    ) : null}
                  </div>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
