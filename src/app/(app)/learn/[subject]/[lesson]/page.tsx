import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Clock, FileText, Lock } from "lucide-react";
import { BookmarkButton } from "@/components/learn/bookmark-button";
import { SaveLessonOffline } from "@/components/offline/save-offline-button";
import { LessonReader } from "@/components/learn/lesson-reader";
import { ReferenceList } from "@/components/learn/reference-list";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { MATERIAL_TYPES, type MaterialMime } from "@/lib/files/detect";
import { Card, CardBody } from "@/components/ui/card";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { loadLesson } from "@/server/services/learning";

export async function generateMetadata(props: PageProps<"/learn/[subject]/[lesson]">): Promise<Metadata> {
  const { subject, lesson } = await props.params;
  const user = await requireUser();
  const l = await asCurrentUser((sql) => loadLesson(sql, user.id, subject, lesson));
  return { title: l ? l.title : "Lesson not found" };
}

export default async function LessonPage(props: PageProps<"/learn/[subject]/[lesson]">) {
  const { subject: subjectSlug, lesson: lessonSlug } = await props.params;
  const user = await requireUser();
  const lesson = await asCurrentUser((sql) => loadLesson(sql, user.id, subjectSlug, lessonSlug));
  if (!lesson) notFound();

  const header = (
    <>
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
        <Link href="/learn" className="hover:text-teal-700 hover:underline">
          Learning centre
        </Link>
        <ChevronRight className="size-4" aria-hidden />
        <Link href={`/learn/${lesson.subject.slug}`} className="hover:text-teal-700 hover:underline">
          {lesson.subject.title}
        </Link>
        <ChevronRight className="size-4" aria-hidden />
        <span className="text-navy-900">{lesson.title}</span>
      </nav>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{lesson.module.title}</p>
          <h1 className="mt-1 text-2xl font-semibold text-navy-900 sm:text-3xl">{lesson.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-4" aria-hidden /> About {lesson.minutes} minutes
            </span>
            {lesson.isFree ? <Badge tone="green">Free</Badge> : <Badge tone="slate">Student Pro</Badge>}
            {lesson.isSample ? <SampleBadge /> : null}
            <span className="text-xs">Version {lesson.version}</span>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <BookmarkButton kind="lesson" refId={lesson.id} bookmarked={lesson.bookmarked} />
          {!lesson.locked && lesson.body ? <SaveLessonOffline id={lesson.id} subject={lesson.subject.slug} lesson={lesson.slug} /> : null}
        </div>
      </div>
    </>
  );

  const pager = (
    <nav aria-label="Lesson navigation" className="no-print flex flex-col gap-3 sm:flex-row sm:justify-between">
      {lesson.prev ? (
        <LinkButton variant="secondary" href={`/learn/${lesson.subject.slug}/${lesson.prev.slug}`} icon={<ChevronLeft className="size-4" aria-hidden />}>
          <span className="truncate">Previous: {lesson.prev.title}</span>
        </LinkButton>
      ) : (
        <span />
      )}
      {lesson.next ? (
        <LinkButton variant="secondary" href={`/learn/${lesson.subject.slug}/${lesson.next.slug}`}>
          <span className="truncate">Next: {lesson.next.title}</span>
          <ChevronRight className="size-4" aria-hidden />
        </LinkButton>
      ) : (
        <LinkButton variant="secondary" href={`/learn/${lesson.subject.slug}`}>
          Back to {lesson.subject.title}
        </LinkButton>
      )}
    </nav>
  );

  if (lesson.locked || !lesson.body) {
    return (
      <div className="space-y-6">
        {header}
        <Card>
          <CardBody className="flex flex-col items-center py-10 text-center">
            <Lock className="size-10 text-slate-400" aria-hidden />
            <h2 className="mt-3 text-lg font-semibold text-navy-900">This lesson is part of Student Pro</h2>
            <p className="mt-2 max-w-md text-sm text-slate-600">{lesson.summary}</p>
            <p className="mt-3 max-w-md text-sm text-slate-500">
              Free lessons in this subject are open to you now. <Link href="/plans" className="font-medium text-teal-700 underline">Compare plans</Link> to see what Student Pro includes.
            </p>
          </CardBody>
        </Card>
        {pager}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      <LessonReader
        lesson={{
          id: lesson.id,
          title: lesson.title,
          html: lesson.body.html,
          toc: lesson.body.toc,
          completed: lesson.progress?.status === "completed",
          progressPct: lesson.progress?.progressPct ?? 0,
          notes: lesson.notes,
        }}
        extras={
          <>
            {lesson.body.keyDefinitions.length ? (
              <section aria-labelledby="definitions" className="space-y-2">
                <h2 id="definitions" className="text-lg font-semibold text-navy-900">
                  Key definitions
                </h2>
                <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {lesson.body.keyDefinitions.map((d) => (
                    <div key={d.term} className="grid gap-1 p-3 sm:grid-cols-[12rem_1fr]">
                      <dt className="font-medium text-navy-900">{d.term}</dt>
                      <dd className="text-sm text-slate-700">{d.definition}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
            {lesson.body.concepts.length ? (
              <section aria-labelledby="concepts" className="space-y-2">
                <h2 id="concepts" className="text-lg font-semibold text-navy-900">
                  Important concepts
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {lesson.body.concepts.map((c) => (
                    <div key={c.title} className="rounded-xl border border-slate-200 bg-white p-4">
                      <h3 className="font-medium text-navy-900">{c.title}</h3>
                      <p className="mt-1 text-sm text-slate-700">{c.body}</p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
            {lesson.body.theories.length ? (
              <section aria-labelledby="theories" className="space-y-2">
                <h2 id="theories" className="text-lg font-semibold text-navy-900">
                  Nursing theories
                </h2>
                <ul className="space-y-2">
                  {lesson.body.theories.map((t) => (
                    <li key={t.name} className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="font-medium text-navy-900">{t.name}</p>
                      <p className="mt-1 text-sm text-slate-700">{t.summary}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {lesson.body.clinicalApplications ? (
              <section aria-labelledby="clinical" className="space-y-2">
                <h2 id="clinical" className="text-lg font-semibold text-navy-900">
                  Clinical applications
                </h2>
                <p className="whitespace-pre-line rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-950">
                  {lesson.body.clinicalApplications}
                </p>
                <p className="text-xs text-slate-500">
                  Study support only. In practice, follow your institution&apos;s protocols and work under qualified supervision.
                </p>
              </section>
            ) : null}
            {lesson.activities.length ? (
              <section aria-labelledby="activities" className="space-y-2">
                <h2 id="activities" className="text-lg font-semibold text-navy-900">
                  Learning activities
                </h2>
                <ol className="space-y-2">
                  {lesson.activities.map((a) => (
                    <li key={a.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{a.kind.replace("_", " ")}</p>
                      <p className="mt-1 font-medium text-navy-900">{a.title}</p>
                      <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{a.body}</p>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
            {lesson.body.revisionNotes ? (
              <section aria-labelledby="revision" className="space-y-2">
                <h2 id="revision" className="text-lg font-semibold text-navy-900">
                  Revision notes
                </h2>
                <p className="whitespace-pre-line rounded-xl border border-navy-100 bg-navy-50 p-4 text-sm text-navy-950">
                  {lesson.body.revisionNotes}
                </p>
              </section>
            ) : null}
            {lesson.files.length ? (
              <section aria-labelledby="files" className="space-y-2">
                <h2 id="files" className="text-lg font-semibold text-navy-900">
                  Lesson files
                </h2>
                <ul className="space-y-1 text-sm">
                  {lesson.files.map((f) => (
                    <li key={f.id}>
                      <a href={`/materials/${f.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-2 text-teal-700 underline-offset-2 hover:underline">
                        <FileText className="size-4" aria-hidden />
                        {f.title}
                      </a>
                      <span className="ml-2 text-xs text-slate-500">
                        {MATERIAL_TYPES[f.mimeType as MaterialMime]?.label ?? "File"}, {f.sizeBytes >= 1048576 ? `${(f.sizeBytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(f.sizeBytes / 1024))} KB`}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {lesson.body.references.length ? (
              <section aria-labelledby="references" className="space-y-2">
                <h2 id="references" className="text-lg font-semibold text-navy-900">
                  References and further reading
                </h2>
                <ReferenceList references={lesson.body.references} />
              </section>
            ) : null}
          </>
        }
      />
      {pager}
    </div>
  );
}
