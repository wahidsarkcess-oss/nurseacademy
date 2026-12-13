import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { StudySession } from "@/components/flashcards/study-session";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { FlashcardError, loadDeck, studyQueue } from "@/server/services/flashcards";

export const metadata: Metadata = { title: "Study flashcards" };

const idSchema = z.uuid();

export default async function StudyPage(props: PageProps<"/flashcards/[deckId]/study">) {
  const { deckId } = await props.params;
  if (!idSchema.safeParse(deckId).success) notFound();
  const user = await requireUser();
  const result = await asCurrentUser(async (sql) => {
    const page = await loadDeck(sql, user.id, deckId);
    if (!page) return null;
    if (page.kind === "locked") return { locked: true as const };
    try {
      return { locked: false as const, title: page.deck.title, cards: await studyQueue(sql, user.id, deckId) };
    } catch (err) {
      if (err instanceof FlashcardError) return null;
      throw err;
    }
  });
  if (!result) notFound();
  if (result.locked) redirect(`/flashcards/${deckId}`);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href={`/flashcards/${deckId}`} className="inline-flex items-center gap-1 text-sm text-teal-700 hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        {result.title}
      </Link>
      <PageHeader title="Study session" description="Try to answer before showing the answer, then rate how well you knew it." />
      <StudySession deckId={deckId} deckTitle={result.title} cards={result.cards} />
    </div>
  );
}
