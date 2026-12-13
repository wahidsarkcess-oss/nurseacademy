import type { Metadata } from "next";
import { Brain, CalendarClock, Layers } from "lucide-react";
import { StatCard } from "@/components/dashboard/stat-card";
import { DeckBrowser } from "@/components/flashcards/deck-browser";
import { DeckForm } from "@/components/flashcards/deck-form";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { listDecks } from "@/server/services/flashcards";

export const metadata: Metadata = { title: "Flashcards" };

export default async function FlashcardsPage() {
  const user = await requireUser();
  const { decks, subjects, reviewsThisWeek } = await asCurrentUser(async (sql) => {
    const decks = await listDecks(sql, user.id);
    const subjects = await sql.query<{ id: string; title: string }>(
      "select id, title from public.subjects where status = 'published' order by title",
    );
    const [row] = await sql.query<{ n: number }>(
      "select count(*)::int as n from public.activity_log where user_id = $1 and kind = 'flashcard_review' and occurred_at >= now() - interval '7 days'",
      [user.id],
    );
    return { decks, subjects, reviewsThisWeek: row?.n ?? 0 };
  });
  const open = decks.filter((d) => !d.locked);
  const due = open.reduce((n, d) => n + d.stats.due, 0);
  const known = open.reduce((n, d) => n + d.stats.known, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Flashcards"
        description="Spaced repetition: each card comes back just before you are likely to forget it. Rate yourself honestly and the schedule adapts."
      />
      <section className="grid gap-4 sm:grid-cols-3" aria-label="Your flashcard progress">
        <StatCard label="Cards due now" value={due} icon={<CalendarClock className="size-5" />} hint="Cards you have seen before that are ready for review" />
        <StatCard label="Cards known" value={known} icon={<Brain className="size-5" />} hint="Scheduled three weeks or more ahead" />
        <StatCard label="Reviews in the last 7 days" value={reviewsThisWeek} icon={<Layers className="size-5" />} />
      </section>
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <DeckBrowser decks={decks} />
        <Card className="h-fit">
          <CardHeader title="Make your own deck" description="Private to you. Add cards one at a time or paste a list." />
          <CardBody>
            <DeckForm subjects={subjects} />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
