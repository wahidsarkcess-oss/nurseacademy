"use client";

import { ArrowLeft, BookOpen, Check, CloudOff, Layers, Trash2, Wifi } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Brand } from "@/components/shell/brand";
import { SampleBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import {
  deleteDeck,
  deleteLesson,
  enqueue,
  listDecks,
  listLessons,
  listQueue,
  newItemId,
  offlineSupported,
  offlineUserId,
  saveDeck,
  saveLesson,
  type SavedDeck,
  type SavedLesson,
} from "@/lib/offline/store";
import { MAX_OFFLINE_AGE_DAYS, OFFLINE_GRADES } from "@/lib/offline/types";

type View = { kind: "list" } | { kind: "lesson"; id: string } | { kind: "deck"; id: string };
type Loaded = { userId: string | null; lessons: SavedLesson[]; decks: SavedDeck[]; pending: number };

const MAX_AGE_MS = MAX_OFFLINE_AGE_DAYS * 24 * 60 * 60 * 1000;

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

function secondsSince(startedAt: number): number {
  return Math.min(86_400, Math.max(0, Math.round((Date.now() - startedAt) / 1000)));
}

function now(): number {
  return Date.now();
}

/** Works out which saved item matches the address the person tried to open while offline. */
function viewForPath(path: string, data: Loaded): View | null {
  const lesson = path.match(/^\/learn\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/);
  if (lesson) {
    const hit = data.lessons.find((l) => l.subject.slug === lesson[1] && l.slug === lesson[2]);
    return hit ? { kind: "lesson", id: hit.id } : null;
  }
  const deck = path.match(/^\/flashcards\/([0-9a-f-]{36})(\/study)?\/?$/);
  if (deck) {
    const hit = data.decks.find((d) => d.id === deck[1]);
    return hit ? { kind: "deck", id: hit.id } : null;
  }
  return null;
}

export function OfflineLibrary() {
  const [data, setData] = useState<Loaded | null>(null);
  const online = useOnline();
  const [view, setView] = useState<View>({ kind: "list" });
  const [missedPath, setMissedPath] = useState<string | null>(null);
  const first = useRef(true);

  const load = useCallback(async (): Promise<Loaded> => {
    const userId = offlineSupported() ? offlineUserId() : null;
    if (!userId) return { userId: null, lessons: [], decks: [], pending: 0 };
    // Copies that haven't been refreshed for a long time are removed, so old or withdrawn content doesn't linger.
    const now = Date.now();
    const lessons: SavedLesson[] = [];
    for (const l of await listLessons(userId)) {
      if (now - Date.parse(l.savedAt) > MAX_AGE_MS) await deleteLesson(userId, l.id);
      else lessons.push(l);
    }
    const decks: SavedDeck[] = [];
    for (const d of await listDecks(userId)) {
      if (now - Date.parse(d.savedAt) > MAX_AGE_MS) await deleteDeck(userId, d.id);
      else decks.push(d);
    }
    lessons.sort((a, b) => a.subject.title.localeCompare(b.subject.title) || a.title.localeCompare(b.title));
    decks.sort((a, b) => a.title.localeCompare(b.title));
    return { userId, lessons, decks, pending: (await listQueue(userId)).length };
  }, []);

  const reload = useCallback(async () => setData(await load()), [load]);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((loaded) => {
        if (cancelled) return;
        setData(loaded);
        if (first.current) {
          first.current = false;
          const path = window.location.pathname;
          if (path !== "/offline") {
            const match = viewForPath(path, loaded);
            if (match) setView(match);
            else setMissedPath(path);
          }
        }
      })
      .catch(() => !cancelled && setData({ userId: null, lessons: [], decks: [], pending: 0 }));
    return () => {
      cancelled = true;
    };
  }, [load]);

  const lesson = view.kind === "lesson" ? data?.lessons.find((l) => l.id === view.id) : undefined;
  const deck = view.kind === "deck" ? data?.decks.find((d) => d.id === view.id) : undefined;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
        <Brand />
        <span className={online ? "ml-auto inline-flex items-center gap-1 text-sm text-teal-700" : "ml-auto inline-flex items-center gap-1 text-sm text-amber-700"} role="status">
          {online ? <Wifi className="size-4" aria-hidden /> : <CloudOff className="size-4" aria-hidden />}
          {online ? "Online" : "Offline"}
        </span>
      </header>
      <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6">
        {online ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-900">
            <span>
              You&apos;re connected.
              {data && data.pending > 0 ? ` Open NurseAcademy to send the ${data.pending} ${data.pending === 1 ? "change" : "changes"} you made offline.` : ""}
            </span>
            <LinkButton href="/dashboard" size="sm" variant="primary">
              Open NurseAcademy
            </LinkButton>
          </div>
        ) : (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            You&apos;re offline. Only lessons and flashcard decks saved on this device can be opened.
            {data && data.pending > 0 ? ` ${data.pending} offline ${data.pending === 1 ? "change is" : "changes are"} waiting and will be sent when you reconnect and open NurseAcademy.` : ""}
          </p>
        )}
        {missedPath && view.kind === "list" ? (
          <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
            The page you tried to open isn&apos;t saved on this device, so it needs a connection.
          </p>
        ) : null}

        {!data ? (
          <p className="text-sm text-slate-500">Loading what&apos;s saved on this device…</p>
        ) : view.kind === "lesson" && lesson && data.userId ? (
          <OfflineLessonView userId={data.userId} lesson={lesson} onBack={() => setView({ kind: "list" })} onChanged={reload} />
        ) : view.kind === "deck" && deck && data.userId ? (
          <OfflineDeckReview userId={data.userId} deck={deck} onBack={() => setView({ kind: "list" })} onChanged={reload} />
        ) : (
          <SavedList data={data} open={setView} />
        )}
      </main>
    </div>
  );
}

function SavedList({ data, open }: { data: Loaded; open: (v: View) => void }) {
  if (!data.userId || (data.lessons.length === 0 && data.decks.length === 0)) {
    return (
      <Card>
        <CardBody className="space-y-2 text-sm text-slate-700">
          <h1 className="text-lg font-semibold text-navy-900">Nothing is saved on this device yet</h1>
          <p>
            While you&apos;re online, open a lesson or a flashcard deck and choose <strong>Save for offline</strong>. It will then be listed here and open
            without a connection.
          </p>
          <p className="text-slate-500">Practice exams, the AI tutor and your notes need a connection, so they aren&apos;t saved on the device.</p>
        </CardBody>
      </Card>
    );
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-navy-900">Saved for offline</h1>
        <p className="mt-1 text-sm text-slate-500">
          These are on this device only. Copies are refreshed when you&apos;re online and removed after {MAX_OFFLINE_AGE_DAYS} days without a refresh, or
          when you sign out.
        </p>
      </div>
      <Card>
        <CardHeader title={`Lessons (${data.lessons.length})`} icon={<BookOpen className="size-5" aria-hidden />} />
        <CardBody>
          {data.lessons.length === 0 ? (
            <p className="text-sm text-slate-500">No lessons saved.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.lessons.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => open({ kind: "lesson", id: l.id })} className="flex w-full items-start justify-between gap-3 py-3 text-left hover:bg-slate-50">
                    <span>
                      <span className="block text-sm font-medium text-navy-900">{l.title}</span>
                      <span className="block text-xs text-slate-500">
                        {l.subject.title} · saved {formatDateTime(l.savedAt)}
                      </span>
                    </span>
                    {l.completedOffline ? <Check className="size-4 shrink-0 text-teal-600" aria-label="Marked complete" /> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={`Flashcard decks (${data.decks.length})`} icon={<Layers className="size-5" aria-hidden />} />
        <CardBody>
          {data.decks.length === 0 ? (
            <p className="text-sm text-slate-500">No decks saved.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.decks.map((d) => (
                <li key={d.id}>
                  <button type="button" onClick={() => open({ kind: "deck", id: d.id })} className="flex w-full items-start justify-between gap-3 py-3 text-left hover:bg-slate-50">
                    <span>
                      <span className="block text-sm font-medium text-navy-900">{d.title}</span>
                      <span className="block text-xs text-slate-500">
                        {d.cards.length} cards · {d.cards.filter((c) => c.due).length} due · saved {formatDateTime(d.savedAt)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <Button variant="ghost" size="sm" onClick={onBack} icon={<ArrowLeft className="size-4" aria-hidden />}>
      All saved items
    </Button>
  );
}

function OfflineLessonView({ userId, lesson, onBack, onChanged }: { userId: string; lesson: SavedLesson; onBack: () => void; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  async function complete() {
    setBusy(true);
    try {
      await enqueue(userId, { id: newItemId(), kind: "lesson_complete", lessonId: lesson.id, at: new Date().toISOString() });
      await saveLesson(userId, { ...lesson, completedOffline: true });
      await onChanged();
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    await deleteLesson(userId, lesson.id);
    await onChanged();
    onBack();
  }
  return (
    <div className="space-y-5">
      <BackButton onBack={onBack} />
      <div>
        <p className="text-sm text-slate-500">
          {lesson.subject.title} · {lesson.module.title}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-navy-900">{lesson.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>About {lesson.minutes} minutes</span>
          {lesson.isSample ? <SampleBadge /> : null}
          <span>Offline copy saved {formatDateTime(lesson.savedAt)}</span>
        </div>
      </div>
      {/* The lesson HTML was cleaned on the server before it was saved on this device. */}
      <article className="prose-lesson rounded-2xl border border-slate-200 bg-white p-5 sm:p-8" dangerouslySetInnerHTML={{ __html: lesson.html }} />
      {lesson.keyDefinitions.length > 0 ? (
        <Section title="Key definitions">
          <dl className="space-y-2">
            {lesson.keyDefinitions.map((d) => (
              <div key={d.term}>
                <dt className="font-medium text-navy-900">{d.term}</dt>
                <dd className="text-slate-700">{d.definition}</dd>
              </div>
            ))}
          </dl>
        </Section>
      ) : null}
      {lesson.concepts.length > 0 ? (
        <Section title="Core concepts">
          {lesson.concepts.map((c) => (
            <div key={c.title}>
              <p className="font-medium text-navy-900">{c.title}</p>
              <p className="whitespace-pre-line text-slate-700">{c.body}</p>
            </div>
          ))}
        </Section>
      ) : null}
      {lesson.theories.length > 0 ? (
        <Section title="Nursing theories">
          {lesson.theories.map((t) => (
            <div key={t.name}>
              <p className="font-medium text-navy-900">{t.name}</p>
              <p className="text-slate-700">{t.summary}</p>
            </div>
          ))}
        </Section>
      ) : null}
      {lesson.clinicalApplications ? (
        <Section title="Clinical applications">
          <p className="whitespace-pre-line text-slate-700">{lesson.clinicalApplications}</p>
        </Section>
      ) : null}
      {lesson.revisionNotes ? (
        <Section title="Revision notes">
          <p className="whitespace-pre-line text-slate-700">{lesson.revisionNotes}</p>
        </Section>
      ) : null}
      {lesson.references.length > 0 ? (
        <Section title="References">
          <ul className="list-disc space-y-1 pl-5 text-slate-700">
            {lesson.references.map((r) => (
              <li key={r.title}>
                {r.title}
                {r.publisher ? `, ${r.publisher}` : ""}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        {lesson.completedOffline ? (
          <p className="inline-flex items-center gap-1 text-sm font-medium text-teal-700">
            <Check className="size-4" aria-hidden /> Marked complete. It will be added to your progress when you reconnect.
          </p>
        ) : (
          <Button onClick={complete} loading={busy} icon={<Check className="size-4" aria-hidden />}>
            Mark as complete
          </Button>
        )}
        <Button variant="ghost" onClick={remove} icon={<Trash2 className="size-4" aria-hidden />}>
          Remove from device
        </Button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody className="space-y-3 text-sm">{children}</CardBody>
    </Card>
  );
}

const gradeLabels: Record<(typeof OFFLINE_GRADES)[number], string> = { again: "Again", hard: "Hard", good: "Good", easy: "Easy" };

function OfflineDeckReview({ userId, deck, onBack, onChanged }: { userId: string; deck: SavedDeck; onBack: () => void; onChanged: () => Promise<void> }) {
  // Due cards first, then the rest of the deck for extra practice.
  const order = useMemo(() => [...deck.cards.filter((c) => c.due), ...deck.cards.filter((c) => !c.due)].map((c) => c.id), [deck.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const shownAt = useRef(0);
  const card = deck.cards.find((c) => c.id === order[index]);

  useEffect(() => {
    shownAt.current = now();
  }, [index]);

  async function grade(g: (typeof OFFLINE_GRADES)[number]) {
    if (!card) return;
    const seconds = secondsSince(shownAt.current);
    await enqueue(userId, { id: newItemId(), kind: "card_grade", cardId: card.id, grade: g, seconds, at: new Date().toISOString() });
    await saveDeck(userId, { ...deck, cards: deck.cards.map((c) => (c.id === card.id ? { ...c, due: false } : c)) });
    setDone((n) => n + 1);
    setRevealed(false);
    setIndex((i) => i + 1);
    await onChanged();
  }

  return (
    <div className="space-y-5">
      <BackButton onBack={onBack} />
      <div>
        <h1 className="text-2xl font-semibold text-navy-900">{deck.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {deck.isSample ? <SampleBadge /> : null}
          <span>
            Card {Math.min(index + 1, order.length)} of {order.length}
          </span>
          <span>{done} reviewed offline</span>
        </div>
      </div>
      {card ? (
        <Card>
          <CardBody className="space-y-5">
            <p className="whitespace-pre-line text-lg text-navy-900">{card.front}</p>
            {revealed ? (
              <>
                <hr className="border-slate-200" />
                <p className="whitespace-pre-line text-slate-700">{card.back}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {OFFLINE_GRADES.map((g) => (
                    <Button key={g} variant={g === "again" ? "secondary" : g === "good" ? "accent" : "secondary"} onClick={() => void grade(g)}>
                      {gradeLabels[g]}
                    </Button>
                  ))}
                </div>
              </>
            ) : (
              <Button onClick={() => setRevealed(true)}>Show answer</Button>
            )}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody className="space-y-2 text-sm text-slate-700">
            <p className="font-medium text-navy-900">You&apos;ve been through every card in this deck.</p>
            <p>Your answers are saved on this device and will update your review schedule when you reconnect.</p>
          </CardBody>
        </Card>
      )}
      <p className="text-xs text-slate-500">
        If you also reviewed one of these cards on another device after this one, the newer review is kept and this one is skipped.
      </p>
    </div>
  );
}
