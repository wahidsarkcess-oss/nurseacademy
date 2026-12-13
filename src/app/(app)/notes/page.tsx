import type { Metadata } from "next";
import { Bookmark, Download, NotebookPen, Search } from "lucide-react";
import { BookmarkList } from "@/components/notes/bookmark-list";
import { NoteForm } from "@/components/notes/note-form";
import { NoteList } from "@/components/notes/note-list";
import Link from "next/link";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { loadBookmarks } from "@/server/services/learning";
import { listNotes, noteSubjects } from "@/server/services/notes";

export const metadata: Metadata = { title: "My notes" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function NotesPage(props: PageProps<"/notes">) {
  const user = await requireUser();
  const search = await props.searchParams;
  const query = first(search.q).trim().slice(0, 200);
  const subjectParam = first(search.subject);
  const subjectId = UUID.test(subjectParam) ? subjectParam : null;

  const { notes, usedSubjects, subjects, bookmarks, total } = await asCurrentUser(async (sql) => {
    const notes = await listNotes(sql, user.id, { query, subjectId, limit: 200 });
    const usedSubjects = await noteSubjects(sql, user.id);
    const subjects = await sql.query<{ id: string; title: string }>(
      "select id, title from public.subjects where status = 'published' order by title",
    );
    const bookmarks = await loadBookmarks(sql, user.id);
    const [row] = await sql.query<{ n: number }>("select count(*)::int as n from public.study_notes where user_id = $1", [user.id]);
    return { notes, usedSubjects, subjects, bookmarks, total: row?.n ?? 0 };
  });

  const exportParams = new URLSearchParams();
  if (query) exportParams.set("q", query);
  if (subjectId) exportParams.set("subject", subjectId);
  const exportHref = `/notes/export${exportParams.size ? `?${exportParams}` : ""}`;
  const filtered = Boolean(query || subjectId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My notes"
        description="Every note you have written, including notes and highlights from lessons. Only you can see them."
        actions={
          total > 0 ? (
            <a href={exportHref} download className={buttonClasses("secondary", "md")}>
              <Download className="size-4" aria-hidden />
              {filtered ? "Export these notes" : "Export all notes"}
            </a>
          ) : null
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <form method="get" action="/notes" className="flex flex-col gap-2 sm:flex-row" role="search">
            <label htmlFor="notes-q" className="sr-only">Search your notes</label>
            <Input id="notes-q" name="q" defaultValue={query} placeholder="Search titles, text and highlights" maxLength={200} />
            <label htmlFor="notes-subject" className="sr-only">Subject</label>
            <Select id="notes-subject" name="subject" defaultValue={subjectId ?? ""} className="sm:w-56">
              <option value="">All subjects</option>
              {usedSubjects.map((s) => (
                <option key={s.id} value={s.id}>{s.title} ({s.count})</option>
              ))}
            </Select>
            <Button type="submit" icon={<Search className="size-4" aria-hidden />}>Search</Button>
          </form>
          {filtered ? (
            <p className="text-sm text-slate-600">
              {notes.length} {notes.length === 1 ? "note matches" : "notes match"}.{" "}
              <Link href="/notes" className="text-teal-700 underline-offset-2 hover:underline">Clear search</Link>
            </p>
          ) : null}
          {notes.length > 0 ? (
            <NoteList notes={notes} subjects={subjects} />
          ) : (
            <EmptyState
              icon={<NotebookPen className="size-6" aria-hidden />}
              title={filtered ? "No notes match" : "No notes yet"}
              description={
                filtered
                  ? "Try other words or another subject."
                  : "Write one here, or add notes and highlights while you read a lesson."
              }
            />
          )}
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="New note" description="Quick notes that are not tied to a lesson." />
            <CardBody>
              <NoteForm subjects={subjects} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Bookmarks" icon={<Bookmark className="size-5" aria-hidden />} description="Lessons, skills and references you saved." />
            <CardBody>
              {bookmarks.length > 0 ? (
                <BookmarkList bookmarks={bookmarks} />
              ) : (
                <p className="text-sm text-slate-600">Use the bookmark button on a lesson, skill or reference to save it here.</p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
