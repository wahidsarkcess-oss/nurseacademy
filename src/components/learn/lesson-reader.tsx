"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { CheckCircle2, Highlighter, ListTree, NotebookPen, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ProgressBar } from "@/components/ui/feedback";
import { Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { addLessonNoteAction, deleteLessonNoteAction, markLessonCompleteAction, saveLessonProgressAction } from "@/server/actions/learning";
import { clearMarks, markText } from "./highlight";

type Note = { id: string; title: string; body: string; highlight: string | null; updatedAt: string };
type ReaderLesson = {
  id: string;
  title: string;
  html: string;
  toc: { id: string; title: string; level: number }[];
  completed: boolean;
  progressPct: number;
  notes: Note[];
};

const SAVE_EVERY_MS = 30_000;
const IDLE_AFTER_MS = 90_000;

export function LessonReader({ lesson, extras }: { lesson: ReaderLesson; extras: ReactNode }) {
  const toast = useToast();
  const articleRef = useRef<HTMLDivElement>(null);
  const [readPct, setReadPct] = useState(lesson.progressPct);
  const [completed, setCompleted] = useState(lesson.completed);
  const [pending, start] = useTransition();
  const [selection, setSelection] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [noteError, setNoteError] = useState<string | undefined>();
  const [find, setFind] = useState("");
  const [findCount, setFindCount] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Reading progress and time: count seconds only while the tab is visible and the reader is active.
  const unsaved = useRef({ seconds: 0, pct: lesson.progressPct, savedPct: lesson.progressPct });
  const lastActivity = useRef(0);

  const flush = useCallback(() => {
    const u = unsaved.current;
    if (u.seconds < 5 && u.pct <= u.savedPct) return;
    const payload = { lessonId: lesson.id, progressPct: u.pct, seconds: Math.round(u.seconds) };
    u.seconds = 0;
    u.savedPct = u.pct;
    void saveLessonProgressAction(payload).catch(() => undefined);
  }, [lesson.id]);

  useEffect(() => {
    lastActivity.current = Date.now();
    const onActivity = () => {
      lastActivity.current = Date.now();
    };
    const onScroll = () => {
      onActivity();
      const el = articleRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const seen = Math.min(Math.max(window.innerHeight - rect.top, 0), rect.height);
      const pct = rect.height > 0 ? Math.round((seen / rect.height) * 100) : 0;
      if (pct > unsaved.current.pct) {
        unsaved.current.pct = Math.min(pct, 100);
        setReadPct(unsaved.current.pct);
      }
    };
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - lastActivity.current < IDLE_AFTER_MS) unsaved.current.seconds += 1;
    }, 1000);
    const saver = window.setInterval(flush, SAVE_EVERY_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onActivity);
    window.addEventListener("pointermove", onActivity, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(saver);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("pointermove", onActivity);
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [flush]);

  // Saved highlights shown in the text.
  useEffect(() => {
    const root = articleRef.current;
    if (!root) return;
    clearMarks(root, "data-note");
    for (const n of lesson.notes) if (n.highlight) markText(root, n.highlight, "data-note", n.id);
  }, [lesson.notes]);

  // Capture a text selection inside the lesson for highlighting.
  useEffect(() => {
    const onSelect = () => {
      const sel = window.getSelection();
      const root = articleRef.current;
      if (!sel || !root || sel.isCollapsed || !sel.anchorNode || !root.contains(sel.anchorNode)) return;
      const text = sel.toString().trim().replace(/\s+/g, " ");
      if (text.length >= 2) setSelection(text.slice(0, 2000));
    };
    document.addEventListener("selectionchange", onSelect);
    return () => document.removeEventListener("selectionchange", onSelect);
  }, []);

  function runFind(value: string) {
    setFind(value);
    const root = articleRef.current;
    if (!root) return;
    clearMarks(root, "data-find");
    if (value.trim().length < 2) {
      setFindCount(null);
      return;
    }
    const marks = markText(root, value, "data-find", "1", { all: true });
    setFindCount(marks.length);
    marks[0]?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function saveNote(withHighlight: boolean) {
    setNoteError(undefined);
    start(async () => {
      const result = await addLessonNoteAction({
        lessonId: lesson.id,
        title: "",
        body: noteBody,
        highlight: withHighlight ? selection : undefined,
      });
      if (result.ok) {
        setNoteBody("");
        if (withHighlight) setSelection("");
        toast.show(result.message ?? "Saved.", "success");
      } else {
        setNoteError(result.fieldErrors?.body ?? result.fieldErrors?.highlight ?? result.error);
      }
    });
  }

  function toggleComplete() {
    start(async () => {
      flush();
      const result = await markLessonCompleteAction(lesson.id, !completed);
      if (result.ok) {
        setCompleted(!completed);
        if (!completed) setReadPct(100);
        toast.show(result.message ?? "Saved.", "success");
      } else toast.show(result.error, "error");
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="min-w-0 space-y-8">
        <div className="no-print sticky top-16 z-20 -mx-4 border-b border-slate-200 bg-surface/95 px-4 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-3">
          <ProgressBar value={completed ? 100 : readPct} label="Reading progress" />
          <p className="mt-1 text-xs text-slate-500">{completed ? "Completed" : `${readPct}% read`}</p>
        </div>

        <article ref={articleRef} className="prose-lesson rounded-2xl border border-slate-200 bg-white p-5 sm:p-8" dangerouslySetInnerHTML={{ __html: lesson.html }} />

        {extras}

        <div className="no-print flex flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-600">
            {completed ? "You have completed this lesson." : "Finished reading? Mark the lesson complete to update your progress."}
          </p>
          <Button
            variant={completed ? "secondary" : "accent"}
            loading={pending}
            onClick={toggleComplete}
            icon={<CheckCircle2 className="size-4" aria-hidden />}
          >
            {completed ? "Mark as not complete" : "Mark as complete"}
          </Button>
        </div>
      </div>

      <aside className="no-print space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
        {lesson.toc.length ? (
          <nav aria-labelledby="toc-heading" className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 id="toc-heading" className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <ListTree className="size-4" aria-hidden /> In this lesson
            </h2>
            <ol className="mt-2 space-y-1 text-sm">
              {lesson.toc.map((t) => (
                <li key={t.id} className={t.level === 3 ? "pl-3" : ""}>
                  <a href={`#${t.id}`} className="text-slate-600 hover:text-teal-700 hover:underline">
                    {t.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <label htmlFor="lesson-find" className="flex items-center gap-2 text-sm font-semibold text-navy-900">
            <Search className="size-4" aria-hidden /> Find in this lesson
          </label>
          <div className="mt-2 flex gap-2">
            <Input id="lesson-find" type="search" value={find} onChange={(e) => runFind(e.target.value)} placeholder="Word or phrase" />
          </div>
          {findCount !== null ? (
            <p className="mt-1 text-xs text-slate-500" aria-live="polite">
              {findCount === 0 ? "No matches" : `${findCount} match${findCount === 1 ? "" : "es"} highlighted`}
            </p>
          ) : null}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
            <NotebookPen className="size-4" aria-hidden /> My notes
          </h2>
          {selection ? (
            <div className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
              <div className="flex items-start justify-between gap-2">
                <p className="line-clamp-3">&ldquo;{selection}&rdquo;</p>
                <button type="button" onClick={() => setSelection("")} className="rounded p-0.5 hover:bg-amber-100" aria-label="Clear selected text">
                  <X className="size-3.5" aria-hidden />
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">Select text in the lesson to highlight it with a note.</p>
          )}
          <label htmlFor="note-body" className="sr-only">
            Note
          </label>
          <Textarea
            id="note-body"
            className="mt-2"
            rows={3}
            maxLength={20000}
            value={noteBody}
            invalid={Boolean(noteError)}
            aria-describedby={noteError ? "note-error" : undefined}
            onChange={(e) => setNoteBody(e.target.value)}
            placeholder="Write a note"
          />
          {noteError ? (
            <p id="note-error" className="mt-1 text-xs text-red-600">
              {noteError}
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" loading={pending} onClick={() => saveNote(false)} disabled={!noteBody.trim()}>
              Save note
            </Button>
            <Button size="sm" variant="secondary" loading={pending} onClick={() => saveNote(true)} disabled={!selection} icon={<Highlighter className="size-4" aria-hidden />}>
              Highlight
            </Button>
          </div>
          {lesson.notes.length ? (
            <ul className="mt-4 space-y-3 border-t border-slate-100 pt-3">
              {lesson.notes.map((n) => (
                <li key={n.id} className="text-sm">
                  {n.highlight ? (
                    <button
                      type="button"
                      className="block w-full rounded bg-amber-50 px-2 py-1 text-left text-xs text-amber-900 hover:bg-amber-100"
                      onClick={() => articleRef.current?.querySelector(`mark[data-note="${n.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })}
                    >
                      &ldquo;{n.highlight}&rdquo;
                    </button>
                  ) : null}
                  {n.body ? <p className="mt-1 whitespace-pre-line text-slate-700">{n.body}</p> : null}
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                    <span>{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Accra" }).format(new Date(n.updatedAt))}</span>
                    <button type="button" onClick={() => setDeleteId(n.id)} className="inline-flex items-center gap-1 rounded px-1 text-red-600 hover:bg-red-50">
                      <Trash2 className="size-3.5" aria-hidden /> Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </aside>

      <ConfirmDialog
        open={deleteId !== null}
        title="Delete this note?"
        description="The note and its highlight will be removed. This cannot be undone."
        confirmLabel="Delete note"
        tone="danger"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          const id = deleteId;
          setDeleteId(null);
          if (!id) return;
          start(async () => {
            const result = await deleteLessonNoteAction(id);
            toast.show(result.ok ? (result.message ?? "Deleted.") : result.error, result.ok ? "success" : "error");
          });
        }}
      />
    </div>
  );
}
