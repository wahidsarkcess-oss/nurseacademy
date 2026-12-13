import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ChevronRight, Circle, Clock, Lock } from "lucide-react";
import { BookmarkButton } from "@/components/learn/bookmark-button";
import { CurriculumNotice } from "@/components/learn/curriculum-notice";
import { EnrolButton } from "@/components/learn/enrol-button";
import { ReferenceList } from "@/components/learn/reference-list";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/feedback";
import { percentage } from "@/lib/stats";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { loadSubject } from "@/server/services/learning";

export async function generateMetadata(props: PageProps<"/learn/[subject]">): Promise<Metadata> {
  const { subject } = await props.params;
  const user = await requireUser();
  const s = await asCurrentUser((sql) => loadSubject(sql, user.id, subject));
  return { title: s ? s.title : "Subject not found" };
}

export default async function SubjectPage(props: PageProps<"/learn/[subject]">) {
  const { subject: slug } = await props.params;
  const user = await requireUser();
  const subject = await asCurrentUser((sql) => loadSubject(sql, user.id, slug));
  if (!subject) notFound();

  const pct = percentage(subject.completedLessons, subject.totalLessons);
  const hasLocked = subject.modules.some((m) => m.lessons.some((l) => l.locked));

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm text-slate-500">
        <Link href="/learn" className="hover:text-teal-700 hover:underline">
          Learning centre
        </Link>
        <ChevronRight className="size-4" aria-hidden />
        <span className="text-navy-900">{subject.title}</span>
      </nav>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="navy">{subject.category}</Badge>
            {subject.isSample ? <SampleBadge /> : null}
            {subject.code ? <span className="text-xs text-slate-400">{subject.code}</span> : null}
          </div>
          <h1 className="mt-2 text-2xl font-semibold text-navy-900 sm:text-3xl">{subject.title}</h1>
          <p className="mt-2 max-w-3xl text-slate-600">{subject.summary}</p>
          {subject.level ? (
            <p className="mt-1 text-sm text-slate-500">
              {[subject.programme, subject.level, subject.semester].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <EnrolButton subjectId={subject.id} enrolled={subject.enrolled} />
          <BookmarkButton kind="subject" refId={subject.id} bookmarked={subject.bookmarked} />
        </div>
      </div>

      {subject.isSample || !subject.curriculumVerified ? <CurriculumNotice /> : <CurriculumNotice verified />}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {subject.overview ? (
            <Card>
              <CardHeader title="Overview" />
              <CardBody>
                <p className="whitespace-pre-line text-slate-700">{subject.overview}</p>
              </CardBody>
            </Card>
          ) : null}

          <section aria-labelledby="modules-heading" className="space-y-4">
            <h2 id="modules-heading" className="text-lg font-semibold text-navy-900">
              Modules and lessons
            </h2>
            {hasLocked && user.plan === "free" ? (
              <p className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600">
                Lessons with a lock are part of Student Pro. Free lessons are open to everyone. <Link href="/plans" className="font-medium text-teal-700 underline">Compare plans</Link> to see what Student Pro includes.
              </p>
            ) : null}
            {subject.modules.length === 0 ? (
              <p className="text-sm text-slate-500">No modules are published for this subject yet.</p>
            ) : (
              subject.modules.map((m, mi) => (
                <Card key={m.id}>
                  <CardHeader title={`Module ${mi + 1}: ${m.title}`} description={m.description || undefined} />
                  <CardBody className="pt-0">
                    {m.lessons.length === 0 ? (
                      <p className="text-sm text-slate-500">Lessons for this module are being written.</p>
                    ) : (
                      <ol className="divide-y divide-slate-100">
                        {m.lessons.map((l) => (
                          <li key={l.id} className="flex items-start gap-3 py-3">
                            {l.locked ? (
                              <Lock className="mt-0.5 size-5 shrink-0 text-slate-400" aria-label="Locked" />
                            ) : l.status === "completed" ? (
                              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-teal-600" aria-label="Completed" />
                            ) : (
                              <Circle className="mt-0.5 size-5 shrink-0 text-slate-300" aria-label={l.status ? "In progress" : "Not started"} />
                            )}
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/learn/${subject.slug}/${l.slug}`}
                                className="font-medium text-navy-900 hover:text-teal-700 hover:underline"
                              >
                                {l.title}
                              </Link>
                              <p className="mt-0.5 text-sm text-slate-600">{l.summary}</p>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="size-3.5" aria-hidden /> {l.minutes} min
                                </span>
                                {l.isFree ? <Badge tone="green">Free</Badge> : <Badge tone="slate">Student Pro</Badge>}
                                {l.isSample ? <SampleBadge /> : null}
                                {l.status === "in_progress" && l.progress > 0 ? <span>{l.progress}% read</span> : null}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </CardBody>
                </Card>
              ))
            )}
          </section>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Your progress" />
            <CardBody>
              <ProgressBar value={pct} label={`${subject.title} progress`} />
              <p className="mt-2 text-sm text-slate-600">
                {subject.completedLessons} of {subject.totalLessons} lessons complete
              </p>
            </CardBody>
          </Card>
          {subject.objectives.length ? (
            <Card>
              <CardHeader title="Learning objectives" />
              <CardBody>
                <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {subject.objectives.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
          {subject.related.length ? (
            <Card>
              <CardHeader title="Related subjects" />
              <CardBody>
                <ul className="space-y-1 text-sm">
                  {subject.related.map((r) => (
                    <li key={r.slug}>
                      <Link href={`/learn/${r.slug}`} className="text-teal-700 hover:underline">
                        {r.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
          {subject.references.length ? (
            <Card>
              <CardHeader title="Further reading" />
              <CardBody>
                <ReferenceList references={subject.references} />
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
