"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Layers, Lock, Search } from "lucide-react";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import type { DeckListItem } from "@/server/services/flashcards";

type Filter = "all" | "mine" | "due" | "platform";

export function DeckBrowser({ decks }: { decks: DeckListItem[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return decks.filter((d) => {
      if (filter === "mine" && !d.isOwn) return false;
      if (filter === "platform" && d.isOwn) return false;
      if (filter === "due" && (d.locked || d.stats.due + d.stats.fresh === 0)) return false;
      if (!q) return true;
      return [d.title, d.description, d.subjectTitle ?? ""].some((t) => t.toLowerCase().includes(q));
    });
  }, [decks, query, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Search decks</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search decks" className="pl-9" />
        </label>
        <label className="sm:w-56">
          <span className="sr-only">Show</span>
          <Select value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            <option value="all">All decks</option>
            <option value="due">Ready to study</option>
            <option value="mine">My decks</option>
            <option value="platform">NurseAcademy decks</option>
          </Select>
        </label>
      </div>
      {shown.length === 0 ? (
        <EmptyState title="No decks match" description="Try another search or filter." icon={<Layers className="size-6" />} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((d) => {
            const studied = d.stats.total ? (d.stats.known / d.stats.total) * 100 : 0;
            return (
              <li key={d.id}>
                <Link
                  href={`/flashcards/${d.id}`}
                  className="flex h-full flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-400 focus-visible:outline-2 focus-visible:outline-teal-600"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-navy-900">{d.title}</p>
                      {d.subjectTitle ? <p className="text-xs text-slate-500">{d.subjectTitle}</p> : null}
                    </div>
                    {d.locked ? (
                      <Badge tone="amber" className="shrink-0"><Lock className="mr-1 size-3" aria-hidden />Student Pro</Badge>
                    ) : d.isOwn ? (
                      <Badge tone="navy" className="shrink-0">My deck</Badge>
                    ) : d.isSample ? (
                      <SampleBadge className="shrink-0" />
                    ) : null}
                  </div>
                  {d.description ? <p className="line-clamp-2 text-sm text-slate-600">{d.description}</p> : null}
                  <div className="mt-auto space-y-2">
                    <p className="text-xs text-slate-600">
                      {d.stats.total} {d.stats.total === 1 ? "card" : "cards"}
                      {d.locked ? "" : ` · ${d.stats.due} due · ${d.stats.fresh} new · ${d.stats.known} known`}
                    </p>
                    {d.locked ? null : <ProgressBar value={studied} label={`${d.title}: cards known`} />}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
