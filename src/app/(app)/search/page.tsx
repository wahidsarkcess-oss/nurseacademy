import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { search } from "@/server/services/learning";

export const metadata: Metadata = { title: "Search" };

/** Turns the database's <<match>> markers into <mark> elements without using raw HTML. */
function Snippet({ text }: { text: string }) {
  const parts = text.split(/(<<|>>)/);
  const out: ReactNode[] = [];
  let inMark = false;
  parts.forEach((p, i) => {
    if (p === "<<") inMark = true;
    else if (p === ">>") inMark = false;
    else if (p) out.push(inMark ? <mark key={i}>{p}</mark> : <span key={i}>{p}</span>);
  });
  return <>{out}</>;
}

export default async function SearchPage(props: PageProps<"/search">) {
  const params = await props.searchParams;
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const q = (raw ?? "").trim().slice(0, 100);
  await requireUser();
  const results = q.length >= 2 ? await asCurrentUser((sql) => search(sql, q)) : null;
  const total = results
    ? results.subjects.length + results.lessons.length + results.skills.length + results.references.length
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Search" description="Search subjects, lessons you can open, clinical skills and the reference library." />
      <form action="/search" method="get" role="search" className="flex gap-2">
        <label htmlFor="search-q" className="sr-only">
          Search
        </label>
        <Input id="search-q" name="q" type="search" defaultValue={q} minLength={2} maxLength={100} required placeholder="For example: oxygen saturation" />
        <Button type="submit">Search</Button>
      </form>

      {results === null ? (
        q.length === 1 ? <p className="text-sm text-slate-500">Type at least two characters.</p> : null
      ) : total === 0 ? (
        <EmptyState title={`No results for “${q}”`} description="Try a shorter phrase or a different word." />
      ) : (
        <div className="space-y-6">
          <p className="text-sm text-slate-500" aria-live="polite">
            {total} result{total === 1 ? "" : "s"} for “{q}”
          </p>
          {results.subjects.length ? (
            <Card>
              <CardHeader title="Subjects" />
              <CardBody className="pt-0">
                <ul className="divide-y divide-slate-100">
                  {results.subjects.map((s) => (
                    <li key={s.slug} className="py-3">
                      <Link href={`/learn/${s.slug}`} className="font-medium text-navy-900 hover:text-teal-700 hover:underline">
                        {s.title}
                      </Link>
                      <p className="mt-0.5 text-sm text-slate-600">{s.summary}</p>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
          {results.lessons.length ? (
            <Card>
              <CardHeader title="Lessons" />
              <CardBody className="pt-0">
                <ul className="divide-y divide-slate-100">
                  {results.lessons.map((l) => (
                    <li key={`${l.subjectSlug}/${l.slug}`} className="py-3">
                      <div className="flex items-center gap-2">
                        {l.locked ? <Lock className="size-4 text-slate-400" aria-label="Student Pro lesson" /> : null}
                        <Link href={`/learn/${l.subjectSlug}/${l.slug}`} className="font-medium text-navy-900 hover:text-teal-700 hover:underline">
                          {l.title}
                        </Link>
                      </div>
                      <p className="text-xs text-slate-500">{l.subjectTitle}</p>
                      <p className="mt-1 text-sm text-slate-600 [&_mark]:rounded [&_mark]:bg-amber-100 [&_mark]:px-0.5">
                        <Snippet text={l.snippet} />
                      </p>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
          {results.skills.length ? (
            <Card>
              <CardHeader title="Clinical skills" />
              <CardBody className="pt-0">
                <ul className="divide-y divide-slate-100">
                  {results.skills.map((s) => (
                    <li key={s.slug} className="py-3">
                      <div className="flex items-center gap-2">
                        {s.locked ? <Lock className="size-4 text-slate-400" aria-label="Student Pro skill" /> : null}
                        <Link href={`/skills/${s.slug}`} className="font-medium text-navy-900 hover:text-teal-700 hover:underline">
                          {s.title}
                        </Link>
                      </div>
                      <p className="text-xs text-slate-500">{s.category}</p>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
          {results.references.length ? (
            <Card>
              <CardHeader title="Reference library" />
              <CardBody className="pt-0">
                <ul className="divide-y divide-slate-100">
                  {results.references.map((r) => (
                    <li key={r.slug} className="py-3">
                      <div className="flex items-center gap-2">
                        {r.locked ? <Lock className="size-4 text-slate-400" aria-label="Student Pro table" /> : null}
                        <Link href={`/references/${r.slug}`} className="font-medium text-navy-900 hover:text-teal-700 hover:underline">
                          {r.title}
                        </Link>
                      </div>
                      <p className="text-xs text-slate-500">{r.subcategory}</p>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
