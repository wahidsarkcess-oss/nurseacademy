import type { Metadata } from "next";
import Link from "next/link";
import { Layers, Plus } from "lucide-react";
import { StatusBadge } from "@/components/studio/status-badge";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listCollections } from "@/server/services/library";

export const metadata: Metadata = { title: "Flashcard collections" };

export default async function StudioDecksPage() {
  await requireRole("educator", "admin");
  const decks = await asCurrentUser((sql) => listCollections(sql));
  return (
    <>
      <PageHeader
        title="Flashcard collections"
        description="The platform's own collections that every student can study. Students' personal decks stay private and aren't listed here."
        actions={<LinkButton href="/studio/decks/new" icon={<Plus className="size-4" />}>New collection</LinkButton>}
      />
      {decks.length === 0 ? (
        <EmptyState icon={<Layers className="size-6" />} title="No collections yet" description="Add the first collection." />
      ) : (
        <ul className="space-y-2">
          {decks.map((d) => (
            <li key={d.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <Link href={`/studio/decks/${d.id}`} className="font-medium text-navy-900 underline-offset-2 hover:underline">{d.title}</Link>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <StatusBadge status={d.status} />
                <span>{d.cards === 1 ? "1 card" : `${d.cards} cards`}{d.subject ? ` · ${d.subject}` : ""}</span>
                {d.isFree ? <Badge tone="green">Free plan</Badge> : null}
                {d.isSample ? <SampleBadge /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
