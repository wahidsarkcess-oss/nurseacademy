import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, CalendarDays, Clock, Flame, Layers, Stethoscope, Target } from "lucide-react";
import { SubjectProgressChart } from "@/components/dashboard/charts";
import { StatCard } from "@/components/dashboard/stat-card";
import { TopicScoreChart } from "@/components/exams/exam-charts";
import { DailyBarChart, MinutesBySubjectChart, ScoreTrendChart } from "@/components/progress/charts";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { formatMinutes } from "@/lib/stats";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { loadProgress, parseRange, PROGRESS_RANGES } from "@/server/services/progress";

export const metadata: Metadata = { title: "Progress" };

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-500">{children}</p>;
}

export default async function ProgressPage(props: PageProps<"/progress">) {
  const user = await requireUser();
  const search = await props.searchParams;
  const range = parseRange(Array.isArray(search.range) ? search.range[0] : search.range);
  const data = await asCurrentUser((sql) => loadProgress(sql, user.id, range));
  const { study, lessons, exams, flashcards, skills } = data;
  const nothingYet =
    study.totalMinutes === 0 && lessons.completedAllTime === 0 && exams.markedInRange === 0 && flashcards.cardsStudied === 0 && skills.tracked === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Progress"
        description="Worked out from what you have actually done in NurseAcademy: time on lessons, practice exams, flashcards and skills. Nothing here is estimated."
        actions={
          <nav aria-label="Time range" className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {PROGRESS_RANGES.map((r) => (
              <Link
                key={r}
                href={`/progress?range=${r}`}
                aria-current={r === range ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium",
                  r === range ? "bg-white text-navy-900 shadow-sm" : "text-slate-600 hover:text-navy-900",
                )}
              >
                {r} days
              </Link>
            ))}
          </nav>
        }
      />

      {nothingYet ? (
        <EmptyState
          icon={<Target className="size-6" aria-hidden />}
          title="No study records yet"
          description="Read a lesson, take a practice exam or study a flashcard deck, and your progress will show here."
          action={<Link href="/learn" className={buttonClasses("primary", "md")}>Start learning</Link>}
        />
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label={`Summary for the last ${range} days`}>
        <StatCard label={`Study time, last ${range} days`} value={formatMinutes(study.totalMinutes)} icon={<Clock className="size-5" />} hint={`${study.activeDays} active ${study.activeDays === 1 ? "day" : "days"}`} />
        <StatCard label="Current streak" value={`${study.streak} ${study.streak === 1 ? "day" : "days"}`} icon={<Flame className="size-5" />} hint="Days in a row with recorded study time" />
        <StatCard label="Lessons completed" value={lessons.completedInRange} icon={<BookOpenCheck className="size-5" />} hint={`${lessons.completedAllTime} in total`} />
        <StatCard
          label="Practice exam average"
          value={exams.average === null ? "No exams yet" : `${exams.average}%`}
          icon={<Target className="size-5" />}
          hint={exams.markedInRange ? `${exams.markedInRange} marked ${exams.markedInRange === 1 ? "attempt" : "attempts"}, best ${exams.best}%` : `None in the last ${range} days`}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Study time per day" icon={<CalendarDays className="size-5" aria-hidden />} description="Minutes recorded while reading, practising and reviewing." />
          <CardBody>
            {study.totalMinutes > 0 ? (
              <DailyBarChart data={study.daily.map((d) => ({ day: d.day, value: d.minutes }))} unit="min" label="Studied" />
            ) : (
              <Empty>No study time recorded in the last {range} days.</Empty>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Time by subject" description={`Where your study time went in the last ${range} days.`} />
          <CardBody>
            {study.bySubject.length ? <MinutesBySubjectChart data={study.bySubject} /> : <Empty>No time recorded against a subject yet.</Empty>}
            {study.byKind.length ? (
              <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                {study.byKind.map((k) => (
                  <li key={k.kind} className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                    <span className="text-slate-700">{k.label}</span>
                    <span className="text-slate-500">
                      {k.count} {k.count === 1 ? "time" : "times"}
                      {k.minutes ? `, ${formatMinutes(k.minutes)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Practice exam scores" description={`Marked attempts in the last ${range} days, oldest first.`} />
          <CardBody>
            {exams.trend.length ? (
              <ScoreTrendChart data={exams.trend} />
            ) : (
              <Empty>
                No marked practice exams in this period. <Link href="/exams" className="text-teal-700 underline-offset-2 hover:underline">Take one</Link>.
              </Empty>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Exam score by subject" description="Share of marked answers you got right, weakest first." />
          <CardBody>
            {exams.bySubject.length ? <TopicScoreChart data={exams.bySubject} /> : <Empty>Scores by subject appear after your first marked exam.</Empty>}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Topics to revise" description="From your marked answers in this period. A topic needs at least two answers to be listed." />
        <CardBody>
          {exams.weakTopics.length || exams.strongTopics.length ? (
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Below 60%: revise these</h3>
                {exams.weakTopics.length ? (
                  <ul className="space-y-2">
                    {exams.weakTopics.map((t) => (
                      <li key={`${t.subject}:${t.topic}`} className="flex items-center justify-between gap-2 text-sm">
                        <span><span className="font-medium text-slate-800">{t.topic}</span> <span className="text-slate-500">({t.subject})</span></span>
                        <Badge tone="amber">{t.correct} of {t.total}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">No topic is below 60%.</p>
                )}
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">80% or more</h3>
                {exams.strongTopics.length ? (
                  <ul className="space-y-2">
                    {exams.strongTopics.map((t) => (
                      <li key={`${t.subject}:${t.topic}`} className="flex items-center justify-between gap-2 text-sm">
                        <span><span className="font-medium text-slate-800">{t.topic}</span> <span className="text-slate-500">({t.subject})</span></span>
                        <Badge tone="green">{t.correct} of {t.total}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">No topic is at 80% yet.</p>
                )}
              </div>
            </div>
          ) : (
            <Empty>Not enough marked answers yet to show strong and weak topics.</Empty>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Flashcard reviews" icon={<Layers className="size-5" aria-hidden />} description={`${flashcards.reviewsInRange} reviews in the last ${range} days.`} />
          <CardBody className="space-y-4">
            <dl className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Cards studied</dt><dd className="text-xl font-bold text-navy-900">{flashcards.cardsStudied}</dd></div>
              <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Known</dt><dd className="text-xl font-bold text-navy-900">{flashcards.known}</dd></div>
              <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Due now</dt><dd className="text-xl font-bold text-navy-900">{flashcards.dueNow}</dd></div>
            </dl>
            {flashcards.reviewsInRange ? (
              <DailyBarChart data={flashcards.reviewDaily.map((d) => ({ day: d.day, value: d.count }))} unit="reviews" label="Reviews" color="navy" />
            ) : (
              <Empty>
                No reviews in this period. <Link href="/flashcards" className="text-teal-700 underline-offset-2 hover:underline">Study a deck</Link>.
              </Empty>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Clinical skills" icon={<Stethoscope className="size-5" aria-hidden />} description="Your own self-assessment. It is not a sign-off by an educator or clinical supervisor." />
          <CardBody>
            {skills.tracked ? (
              <div className="space-y-3">
                <ul className="space-y-2">
                  {skills.byStatus.map((s) => (
                    <li key={s.status} className="flex justify-between text-sm">
                      <span className="text-slate-700">{s.label}</span>
                      <span className="font-medium text-navy-900">{s.count}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-slate-500">{skills.practiceCount} recorded practice {skills.practiceCount === 1 ? "session" : "sessions"} across {skills.tracked} {skills.tracked === 1 ? "skill" : "skills"}.</p>
              </div>
            ) : (
              <Empty>
                You have not tracked a skill yet. <Link href="/skills" className="text-teal-700 underline-offset-2 hover:underline">Open the skills library</Link>.
              </Empty>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Lessons completed by subject" description="Subjects you are enrolled in or have started." />
        <CardBody>
          {lessons.subjects.length ? (
            <SubjectProgressChart data={lessons.subjects.map((s) => ({ title: s.title, progress: s.progress }))} />
          ) : (
            <Empty>
              Enrol in a subject to track lesson progress. <Link href="/learn" className="text-teal-700 underline-offset-2 hover:underline">Browse subjects</Link>.
            </Empty>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
