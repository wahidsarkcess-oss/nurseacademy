import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, GraduationCap, Lock } from "lucide-react";
import { z } from "zod";
import { CardPreview } from "@/components/flashcards/card-preview";
import { AddCardsPanel, DeckSettings, OwnCardList, ResetProgressButton } from "@/components/flashcards/deck-manager";
import { SaveDeckOffline } from "@/components/offline/save-offline-button";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader, ProgressBar } from "@/components/ui/feedback";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { loadDeck } from "@/server/services/flashcards";

export const metadata: Metadata = { title: "Flashcard deck" };

const idSchema = z.uuid();

export default async function DeckPage(props: PageProps<"/flashcards/[deckId]">) {
  const { deckId } = await props.params;
  if (!idSchema.safeParse(deckId).success) notFound();
  const user = await requireUser();
  const { page, subjects } = await asCurrentUser(async (sql) => ({
    page: await loadDeck(sql, user.id, deckId),
    subjects: await sql.query<{ id: string; title: string }>("select id, title from public.subjects where status = 'published' order by title"),
  }));
  if (!page) notFound();

  const back = (
    <Link href="/flashcards" className="inline-flex items-center gap-1 text-sm text-teal-700 hover:underline">
      <ArrowLeft className="size-4" aria-hidden />
      All decks
    </Link>
  );

  if (page.kind === "locked") {
    return (
      <div className="space-y-6">
        {back}
        <PageHeader title={page.title} description={page.description} />
        <Card>
          <CardBody className="flex flex-col items-center py-10 text-center">
            <Lock className="size-10 text-slate-400" aria-hidden />
            <h2 className="mt-3 text-lg font-semibold text-navy-900">This deck is part of Student Pro</h2>
            <p className="mt-2 text-sm text-slate-600">{page.cardCount} cards.</p>
            <p className="mt-3 max-w-md text-sm text-slate-500">
              <Link href="/plans" className="font-medium text-teal-700 underline">Compare plans</Link> to see what Student Pro includes.
            </p>
          </CardBody>
        </Card>
      </div>
    );
  }

  const d = page.deck;
  const ready = d.stats.due + Math.min(d.stats.fresh, 20);
  return (
    <div className="space-y-6">
      {back}
      <PageHeader
        title={d.title}
        description={d.description || (d.subjectTitle ?? undefined)}
        actions={
          d.stats.total > 0 ? (
            <LinkButton href={`/flashcards/${d.id}/study`} variant="accent" icon={<GraduationCap className="size-4" />}>
              {ready > 0 ? `Study ${ready} ${ready === 1 ? "card" : "cards"}` : "Study"}
            </LinkButton>
          ) : undefined
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        {d.isOwn ? <Badge tone="navy">My deck · private</Badge> : null}
        {d.isSample ? <SampleBadge /> : null}
        {d.subjectTitle ? <Badge>{d.subjectTitle}</Badge> : null}
        {d.stats.total > 0 ? <SaveDeckOffline id={d.id} /> : null}
      </div>
      <Card>
        <CardBody className="space-y-3">
          <dl className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            {[
              ["Cards", d.stats.total],
              ["Due now", d.stats.due],
              ["New", d.stats.fresh],
              ["Known", d.stats.known],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="text-xl font-bold text-navy-900">{value}</dd>
              </div>
            ))}
          </dl>
          <ProgressBar value={d.stats.total ? (d.stats.known / d.stats.total) * 100 : 0} label="Cards known" />
          {d.stats.reviewed > 0 ? <ResetProgressButton deckId={d.id} /> : null}
        </CardBody>
      </Card>

      {d.isOwn ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <Card>
            <CardHeader title="Cards" description={`${d.cards.length} in this deck`} />
            <CardBody>
              {d.cards.length === 0 ? (
                <EmptyState title="No cards yet" description="Add your first card with the form on this page." />
              ) : (
                <OwnCardList deckId={d.id} cards={d.cards} />
              )}
            </CardBody>
          </Card>
          <div className="space-y-6">
            <Card>
              <CardHeader title="Add cards" />
              <CardBody>
                <AddCardsPanel deckId={d.id} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Deck settings" />
              <CardBody>
                <DeckSettings deck={{ id: d.id, title: d.title, description: d.description, subjectId: d.subjectId }} subjects={subjects} />
              </CardBody>
            </Card>
          </div>
        </div>
      ) : (
        <Card>
          <CardHeader title="Cards in this deck" description="Sample study cards written for NurseAcademy. Check facts against your course notes and current references." />
          <CardBody>
            <CardPreview cards={d.cards} />
          </CardBody>
        </Card>
      )}
    </div>
  );
}
