"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { CheckCircle2, Eye, RotateCcw } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { describeInterval, GRADE_LABELS, GRADES, type Grade } from "@/lib/srs";
import { gradeCardAction } from "@/server/actions/flashcards";
import type { StudyCard } from "@/server/services/flashcards";

const GRADE_STYLE: Record<Grade, "danger" | "secondary" | "primary"> = {
  again: "danger",
  hard: "secondary",
  good: "primary",
  easy: "secondary",
};

const GRADE_HINT: Record<Grade, string> = {
  again: "Didn't know it",
  hard: "Got it with effort",
  good: "Knew it",
  easy: "Knew it instantly",
};

/**
 * One study session. Cards rated "Again" come back at the end of the session
 * so they are seen again before finishing. Keyboard: Space shows the answer,
 * 1 to 4 rate the card.
 */
export function StudySession({ deckId, deckTitle, cards }: { deckId: string; deckTitle: string; cards: StudyCard[] }) {
  const [queue, setQueue] = useState<StudyCard[]>(cards);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [counts, setCounts] = useState<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 });
  const [lastNote, setLastNote] = useState("");
  const [pending, start] = useTransition();
  const toast = useToast();
  // When the current card was shown, so the time spent on it can count as study time.
  const shownAt = useRef(0);
  const card = queue[index];
  const done = index >= queue.length;
  const reviewed = counts.again + counts.hard + counts.good + counts.easy;

  const rate = useCallback(
    (grade: Grade) => {
      if (!card || !revealed || pending) return;
      const seconds = shownAt.current ? Math.round((Date.now() - shownAt.current) / 1000) : 0;
      start(async () => {
        const result = await gradeCardAction({ cardId: card.id, grade, seconds });
        if (!result.ok) {
          toast.show(result.error, "error");
          return;
        }
        setCounts((c) => ({ ...c, [grade]: c[grade] + 1 }));
        setLastNote(result.data ? `Next review ${describeInterval(result.data)}.` : "");
        if (grade === "again") setQueue((q) => [...q, card]);
        setIndex((i) => i + 1);
        setRevealed(false);
      });
    },
    [card, revealed, pending, toast],
  );

  useEffect(() => {
    shownAt.current = Date.now();
  }, [index]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.key === " " && !revealed && card) {
        e.preventDefault();
        setRevealed(true);
      }
      const n = Number(e.key);
      if (revealed && n >= 1 && n <= 4) rate(GRADES[n - 1]!);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, card, rate]);

  if (cards.length === 0) {
    return (
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <CheckCircle2 className="mx-auto size-10 text-teal-600" aria-hidden />
        <p className="text-lg font-semibold text-navy-900">Nothing to study right now</p>
        <p className="text-sm text-slate-600">Every card in this deck is scheduled for later. Come back when cards are due, or study another deck.</p>
        <LinkButton href={`/flashcards/${deckId}`} variant="secondary">Back to the deck</LinkButton>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <CheckCircle2 className="mx-auto size-10 text-teal-600" aria-hidden />
        <p className="text-lg font-semibold text-navy-900">Session finished</p>
        <p className="text-sm text-slate-600">
          You reviewed {reviewed} {reviewed === 1 ? "card" : "cards"}: {counts.easy} easy, {counts.good} good, {counts.hard} hard and {counts.again} again.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <LinkButton href={`/flashcards/${deckId}`} variant="secondary">Back to {deckTitle}</LinkButton>
          <LinkButton href="/flashcards">All decks</LinkButton>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <div className="flex items-center justify-between text-sm text-slate-600">
          <span>Card {index + 1} of {queue.length}{card?.isNew ? " · new" : ""}</span>
          <span aria-live="polite">{lastNote}</span>
        </div>
        <ProgressBar value={(index / queue.length) * 100} label="Session progress" />
      </div>
      <section aria-label="Flashcard" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Question</p>
        <p className="mt-2 whitespace-pre-wrap text-lg text-navy-900">{card?.front}</p>
        {revealed ? (
          <div className="mt-6 border-t border-slate-200 pt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-teal-700">Answer</p>
            <p className="mt-2 whitespace-pre-wrap text-slate-800">{card?.back}</p>
          </div>
        ) : null}
      </section>
      {revealed ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="How well did you know it?">
          {GRADES.map((g, i) => (
            <Button key={g} variant={GRADE_STYLE[g]} onClick={() => rate(g)} disabled={pending} className="h-auto flex-col py-3">
              <span>{i + 1}. {GRADE_LABELS[g]}</span>
              <span className="text-xs font-normal opacity-80">{GRADE_HINT[g]}</span>
            </Button>
          ))}
        </div>
      ) : (
        <Button onClick={() => setRevealed(true)} icon={<Eye className="size-4" />} className="w-full">
          Show answer
        </Button>
      )}
      <p className="text-center text-xs text-slate-500">
        Keyboard: Space shows the answer, 1 to 4 rate the card.{" "}
        <Link href={`/flashcards/${deckId}`} className="inline-flex items-center gap-1 underline">
          <RotateCcw className="size-3" aria-hidden />
          Stop and go back
        </Link>
      </p>
    </div>
  );
}
