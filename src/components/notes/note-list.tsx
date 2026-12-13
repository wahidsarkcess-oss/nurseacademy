"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BookOpen, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { deleteNoteAction } from "@/server/actions/notes";
import type { NoteItem } from "@/server/services/notes";
import { NoteForm } from "./note-form";

function NoteCard({ note, subjects }: { note: NoteItem; subjects: { id: string; title: string }[] }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  function remove() {
    start(async () => {
      const result = await deleteNoteAction(note.id);
      setConfirming(false);
      if (!result.ok) {
        toast.show(result.error, "error");
        return;
      }
      toast.show(result.message ?? "Deleted.", "success");
      router.refresh();
    });
  }

  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4">
      {editing ? (
        <NoteForm
          subjects={subjects}
          note={{ id: note.id, revision: note.revision, title: note.title, body: note.body, subjectId: note.subjectId, fromLesson: Boolean(note.lessonTitle) }}
          onDone={() => setEditing(false)}
        />
      ) : (
        <article className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-semibold text-slate-900">{note.title || "Untitled note"}</h3>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" icon={<Pencil className="size-4" aria-hidden />} onClick={() => setEditing(true)}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" aria-hidden />} onClick={() => setConfirming(true)}>
                Delete
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {note.subjectTitle ? <Badge tone="teal">{note.subjectTitle}</Badge> : <Badge>No subject</Badge>}
            {note.lessonHref && note.lessonTitle ? (
              <Link href={note.lessonHref} className="inline-flex items-center gap-1 text-teal-700 underline-offset-2 hover:underline">
                <BookOpen className="size-3.5" aria-hidden /> {note.lessonTitle}
              </Link>
            ) : null}
            <span className="text-slate-500">Edited {new Date(note.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
          </div>
          {note.highlight ? (
            <blockquote className="border-l-4 border-amber-300 bg-amber-50 px-3 py-2 text-sm text-slate-700">{note.highlight}</blockquote>
          ) : null}
          {note.body ? <p className="whitespace-pre-wrap text-sm text-slate-700">{note.body}</p> : null}
        </article>
      )}
      <ConfirmDialog
        open={confirming}
        title="Delete this note?"
        description="The note is removed for good. Export your notes first if you want a copy."
        confirmLabel="Delete note"
        busy={pending}
        onConfirm={remove}
        onCancel={() => setConfirming(false)}
      />
    </li>
  );
}

export function NoteList({ notes, subjects }: { notes: NoteItem[]; subjects: { id: string; title: string }[] }) {
  return (
    <ul className="space-y-3">
      {notes.map((n) => (
        <NoteCard key={`${n.id}:${n.revision}`} note={n} subjects={subjects} />
      ))}
    </ul>
  );
}
