import type { Metadata } from "next";
import Link from "next/link";
import { Award, ClipboardCheck, Clock, History, Lock, Target, TrendingDown, TrendingUp } from "lucide-react";
import { ExamTrendChart } from "@/components/dashboard/charts";
import { StatCard } from "@/components/dashboard/stat-card";
import { CustomExamForm } from "@/components/exams/custom-exam-form";
import { PracticeNotice } from "@/components/exams/practice-notice";
import { StartExamButton } from "@/components/exams/start-exam-button";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { formatDateTime, formatDuration, formatPercent } from "@/lib/format";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { loadExamHome, type AttemptSummary } from "@/server/services/exams";

export const metadata: Metadata = { title: "Practice exams" };

function ResultBadge({ a }: { a: AttemptSummary }) {
  if (a.percentage === null) return <Badge tone="slate">Not marked</Badge>;
  return a.percentage >= a.passMark ? <Badge tone="green">Reached pass mark</Badge> : <Badge tone="amber">Below pass mark</Badge>;
}

export default async function ExamsPage() {
  const user = await requireUser();
  const home = await asCurrentUser((sql) => loadExamHome(sql, user.id));
  const open = home.attempts.filter((a) => a.status === "in_progress");
  const finished = home.attempts.filter((a) => a.status !== "in_progress");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Practice exams"
        description="Take a sample exam or build your own. Answers are marked on the server when you submit, with explanations for every question."
      />
      <PracticeNotice />

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Your practice exam summary">
        <StatCard label="Marked attempts" value={home.stats.marked} icon={<ClipboardCheck className="size-5" />} hint={open.length ? `${open.length} unfinished` : "Submitted and marked exams"} />
        <StatCard label="Average score" value={home.stats.average === null ? "No attempts" : `${home.stats.average}%`} icon={<Target className="size-5" />} hint="Across your marked attempts" />
        <StatCard label="Best score" value={home.stats.best === null ? "No attempts" : `${home.stats.best}%`} icon={<Award className="size-5" />} hint="Your highest marked attempt" />
      </section>

      {open.length ? (
        <Card>
          <CardHeader title="Unfinished exams" icon={<Clock className="size-5" aria-hidden />} description="Your answers are saved. Continue where you left off." />
          <CardBody>
            <ul className="divide-y divide-slate-100">
              {open.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium text-navy-900">{a.title}</p>
                    <p className="text-xs text-slate-500">
                      Started {formatDateTime(a.startedAt)} · {a.questionCount} questions
                      {a.timeUp ? " · Time is up: open it to mark your saved answers" : ""}
                    </p>
                  </div>
                  <LinkButton href={`/exams/attempts/${a.id}`} size="sm" variant={a.timeUp ? "primary" : "secondary"}>
                    {a.timeUp ? "Mark saved answers" : "Continue"}
                  </LinkButton>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="Sample practice exams" description="Ready-made practice sets. Questions and answer order are shuffled each time." />
        <CardBody>
          {home.exams.length === 0 ? (
            <EmptyState title="No practice exams published yet" description="When an administrator publishes a practice exam, it will appear here." />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {home.exams.map((e) => (
                <li key={e.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 p-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-navy-900">{e.title}</h3>
                      {e.isSample ? <SampleBadge /> : null}
                      {e.isFree ? <Badge tone="teal">Free</Badge> : <Badge tone="navy">Student Pro</Badge>}
                    </div>
                    <p className="text-sm text-slate-600">{e.description}</p>
                    <p className="text-xs text-slate-500">
                      {e.subject ?? "Mixed subjects"} · {Math.min(e.questionCount, e.available)} questions ·{" "}
                      {e.timeLimitMinutes ? `${e.timeLimitMinutes} minutes` : "Untimed"} · Pass mark {e.passMark}%
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {e.locked ? (
                      <p className="flex items-center gap-1.5 text-sm text-slate-500">
                        <Lock className="size-4" aria-hidden /> Included with Student Pro
                      </p>
                    ) : e.available === 0 ? (
                      <p className="text-sm text-slate-500">No questions are available for this exam yet.</p>
                    ) : (
                      <StartExamButton examinationId={e.id} />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Build your own practice exam"
          description={home.fullAccess ? "Choose a subject, difficulty and question types." : "Free accounts use the free practice questions. Student Pro adds every subject."}
        />
        <CardBody>
          {home.totalAvailable === 0 ? (
            <EmptyState title="No practice questions available yet" description="Questions appear here once they are published." />
          ) : (
            <CustomExamForm subjects={home.subjects} totalAvailable={home.totalAvailable} />
          )}
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Your results" icon={<History className="size-5" aria-hidden />} description="Your 50 most recent attempts. Only you and educators of your subjects can see them." />
          <CardBody>
            {finished.length === 0 ? (
              <EmptyState title="No marked exams yet" description="Submit a practice exam to see your score, time taken and explanations here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Exam</th>
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">Score</th>
                      <th className="py-2 pr-3 font-medium">Time</th>
                      <th className="py-2 font-medium">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {finished.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 pr-3">
                          <Link href={`/exams/attempts/${a.id}`} className="font-medium text-navy-900 hover:text-teal-700 hover:underline">
                            {a.title}
                          </Link>
                          {a.status === "expired" ? <span className="ml-2 text-xs text-amber-700">Time ran out</span> : null}
                        </td>
                        <td className="py-2 pr-3 text-slate-600">{a.submittedAt ? formatDateTime(a.submittedAt) : ""}</td>
                        <td className="py-2 pr-3 font-semibold text-navy-900">
                          {formatPercent(a.percentage)}
                          {a.maxScore ? <span className="ml-1 font-normal text-slate-500">({a.score}/{a.maxScore})</span> : null}
                        </td>
                        <td className="py-2 pr-3 text-slate-600">{formatDuration(a.timeTakenSeconds)}</td>
                        <td className="py-2">
                          <ResultBadge a={a} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Score trend" description="Your last 10 marked attempts, oldest first." />
            <CardBody>
              {home.stats.trend.length >= 2 ? (
                <ExamTrendChart data={home.stats.trend} />
              ) : (
                <p className="text-sm text-slate-500">Complete at least two practice exams to see a trend.</p>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Topics to revise" icon={<TrendingDown className="size-5" aria-hidden />} description="Below 60% in your recent attempts (at least 2 questions)." />
            <CardBody>
              {home.weakTopics.length ? (
                <ul className="space-y-2 text-sm">
                  {home.weakTopics.map((t) => (
                    <li key={`${t.subject}-${t.topic}`} className="flex items-center justify-between gap-3">
                      <span className="text-slate-700">
                        {t.topic} <span className="text-xs text-slate-400">· {t.subject}</span>
                      </span>
                      <span className="font-semibold text-amber-700">
                        {t.correct}/{t.total}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No weak topics found yet. They appear once you have answered at least 2 questions on a topic.</p>
              )}
            </CardBody>
          </Card>
          {home.strongTopics.length ? (
            <Card>
              <CardHeader title="Strongest topics" icon={<TrendingUp className="size-5" aria-hidden />} description="80% or more in your recent attempts." />
              <CardBody>
                <ul className="space-y-2 text-sm">
                  {home.strongTopics.map((t) => (
                    <li key={`${t.subject}-${t.topic}`} className="flex items-center justify-between gap-3">
                      <span className="text-slate-700">
                        {t.topic} <span className="text-xs text-slate-400">· {t.subject}</span>
                      </span>
                      <span className="font-semibold text-teal-700">
                        {t.correct}/{t.total}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
