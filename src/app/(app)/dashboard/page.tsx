import { BookOpenCheck, CalendarClock, ClipboardCheck, Flame, GraduationCap, Lock, PlayCircle, Target, Timer, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ExamTrendChart, SubjectProgressChart, WeeklyActivityChart } from "@/components/dashboard/charts";
import { StatCard } from "@/components/dashboard/stat-card";
import { StudyTasks } from "@/components/dashboard/study-tasks";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader, ProgressBar } from "@/components/ui/feedback";
import { FormAlert } from "@/components/ui/form";
import { formatMinutes } from "@/lib/stats";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import type { CurrentUser } from "@/server/auth/types";
import { loadDashboard, loadStaffOverview } from "@/server/services/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

function greeting(timeZone = "Africa/Accra") {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function relative(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const params = await searchParams;
  const data = await asCurrentUser((sql) => loadDashboard(sql, user.id));
  const staff = user.role === "student" ? null : await asCurrentUser((sql) => loadStaffOverview(sql, user.id, user.role as "educator" | "admin"));
  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        description={
          <>
            {user.institutionName ? `${user.institutionName} · ` : ""}
            {user.role === "student" ? "Here is where your studies stand today." : "Your study records and the subjects you look after."}
          </>
        }
        actions={user.isDemo ? <Badge tone="amber">Demo account: figures come from demo records</Badge> : null}
      />

      {params.verified ? <FormAlert tone="success">Your email address is verified. Welcome to NurseAcademy.</FormAlert> : null}
      {params.passwordUpdated ? <FormAlert tone="success">Your password has been updated.</FormAlert> : null}

      {staff ? <StaffPanel staff={staff} user={user} /> : null}

      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Overall progress"
          value={`${data.overallProgress}%`}
          icon={<Target className="size-5" />}
          hint={data.totalLessonsInEnrolled ? `Across ${data.enrolledSubjects.length} enrolled subjects` : "Enrol in a subject to start tracking"}
        />
        <StatCard label="Lessons completed" value={data.lessonsCompleted} icon={<BookOpenCheck className="size-5" />} hint={`${data.enrolledSubjects.length} subjects enrolled`} />
        <StatCard
          label="Study streak"
          value={`${data.streak} ${data.streak === 1 ? "day" : "days"}`}
          icon={<Flame className="size-5" />}
          hint={data.streak ? "Days in a row with study activity" : "Study today to start a streak"}
        />
        <StatCard
          label="Practice exam average"
          value={data.exams.averagePercentage === null ? "No attempts" : `${data.exams.averagePercentage}%`}
          icon={<ClipboardCheck className="size-5" />}
          hint={data.exams.attempts ? `${data.exams.attempts} attempts · best ${data.exams.best}%` : "Take a sample practice exam to see your scores here"}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="This week" description={`${formatMinutes(data.weeklyMinutes)} studied in the last 7 days · daily goal ${user.dailyGoalMinutes} min`} icon={<Timer className="size-5" />} />
          <CardBody>
            {data.weeklyMinutes ? <WeeklyActivityChart data={data.weekly} /> : <EmptyState title="No study time recorded this week" description="Time spent reading lessons, practising and revising appears here." />}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Continue learning" icon={<PlayCircle className="size-5" />} />
          <CardBody>
            {data.continueLearning ? (
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-teal-700">{data.continueLearning.subjectTitle}</p>
                  <p className="mt-1 font-semibold text-navy-900">{data.continueLearning.lessonTitle}</p>
                </div>
                <ProgressBar value={data.continueLearning.progress} label={`${data.continueLearning.lessonTitle} progress`} />
                <p className="text-xs text-slate-500">{data.continueLearning.progress}% read · last opened {relative(data.continueLearning.lastViewedAt).toLowerCase()}</p>
                <LinkButton href={`/learn/${data.continueLearning.subjectSlug}/${data.continueLearning.lessonSlug}`} variant="accent" size="sm">
                  Continue reading
                </LinkButton>
              </div>
            ) : (
              <EmptyState
                title="Nothing in progress"
                description="Lessons you start will appear here so you can pick up where you left off."
                action={<LinkButton href="/learn" size="sm" variant="secondary">Browse subjects</LinkButton>}
              />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Enrolled subjects" description="Share of published lessons you have completed" icon={<GraduationCap className="size-5" />} />
          <CardBody className="space-y-5">
            {data.enrolledSubjects.length ? (
              <>
                <SubjectProgressChart data={data.enrolledSubjects.map((s) => ({ title: s.title, progress: s.progress }))} />
                <ul className="divide-y divide-slate-100">
                  {data.enrolledSubjects.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                      <span className="w-20 shrink-0 font-mono text-xs text-slate-500">{s.code}</span>
                      <Link href={`/learn/${s.slug}`} className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800 hover:text-teal-700 hover:underline">
                        {s.title}
                      </Link>
                      {s.isSample ? <SampleBadge /> : null}
                      <span className="text-xs text-slate-500">
                        {s.completedLessons} of {s.totalLessons} lessons
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <EmptyState
                title="You are not enrolled in any subjects yet"
                description="Subjects you enrol in will show your progress here."
                action={<LinkButton href="/learn" size="sm" variant="secondary">Open the learning centre</LinkButton>}
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Study plan" description="Tasks you have set yourself" icon={<CalendarClock className="size-5" />} />
          <CardBody>
            <StudyTasks tasks={data.tasks} subjects={data.subjectOptions} today={data.today} />
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Recently viewed" />
          <CardBody>
            {data.recentlyViewed.length ? (
              <ul className="space-y-3">
                {data.recentlyViewed.map((v) => (
                  <li key={v.lessonId}>
                    <Link href={`/learn/${v.subjectSlug}/${v.lessonSlug}`} className="text-sm font-medium text-slate-800 hover:text-teal-700 hover:underline">
                      {v.lessonTitle}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {v.subjectTitle} · {relative(v.lastViewedAt)} · {v.status === "completed" ? "Completed" : `${v.progress}% read`}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No lessons opened yet" />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Recommended next" description="The next lesson in each of your subjects" />
          <CardBody>
            {data.recommended.length ? (
              <ul className="space-y-3">
                {data.recommended.map((r) => (
                  <li key={r.lessonId} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/learn/${r.subjectSlug}/${r.lessonSlug}`} className="text-sm font-medium text-slate-800 hover:text-teal-700 hover:underline">
                        {r.lessonTitle}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {r.subjectTitle} · about {r.estimatedMinutes} min
                      </p>
                    </div>
                    {r.locked ? (
                      <Badge tone="navy" title="Part of Student Pro">
                        <Lock className="size-3" aria-hidden /> Pro
                      </Badge>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="You're up to date" description="Every published lesson in your subjects has been started." />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Recent practice exam results" action={<Link href="/exams" className="text-sm font-medium text-teal-700 hover:underline">All exams</Link>} />
          <CardBody>
            {data.recentResults.length ? (
              <div className="space-y-4">
                <ExamTrendChart
                  data={[...data.recentResults].reverse().map((r, i) => ({ label: `#${i + 1}`, percentage: r.percentage }))}
                />
                <ul className="space-y-2">
                  {data.recentResults.map((r) => (
                    <li key={r.id} className="flex items-center justify-between text-sm">
                      <Link href={`/exams/attempts/${r.id}`} className="truncate text-slate-700 hover:text-navy-900 hover:underline">{r.title}</Link>
                      <span className="font-semibold text-navy-900">{r.percentage}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <EmptyState title="No practice exams taken yet" description="Your marked practice exams will be listed here." action={<LinkButton href="/exams" size="sm">Go to practice exams</LinkButton>} />
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function StaffPanel({ staff, user }: { staff: NonNullable<Awaited<ReturnType<typeof loadStaffOverview>>>; user: CurrentUser }) {
  return (
    <Card>
      <CardHeader
        title={user.role === "admin" ? "Platform overview" : "Subjects you teach"}
        description={user.role === "admin" ? "Live counts from the database" : "Students enrolled and lessons published in your assigned subjects"}
        icon={<Users className="size-5" />}
      />
      <CardBody className="space-y-4">
        {staff.people ? (
          <div className="flex flex-wrap gap-2">
            {staff.people.map((p) => (
              <Badge key={p.role} tone="navy">
                {p.count} {p.role === "admin" ? "administrators" : `${p.role}s`}
              </Badge>
            ))}
            {staff.totals ? (
              <>
                <Badge tone="teal">{staff.totals.subjects} subjects</Badge>
                <Badge tone="teal">{staff.totals.lessons} published lessons</Badge>
                <Badge tone="amber">{staff.totals.drafts} lessons in draft or review</Badge>
              </>
            ) : null}
          </div>
        ) : null}
        {staff.role === "educator" ? (
          staff.subjects.length ? (
            <ul className="divide-y divide-slate-100">
              {staff.subjects.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 py-2 text-sm">
                  <span className="w-20 font-mono text-xs text-slate-500">{s.code}</span>
                  <Link href={`/learn/${s.slug}`} className="flex-1 font-medium text-slate-800 hover:text-teal-700 hover:underline">
                    {s.title}
                  </Link>
                  <span className="text-xs text-slate-500">
                    {s.students} students · {s.lessons} lessons{s.drafts ? ` · ${s.drafts} drafts` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No subjects assigned yet" description="An administrator can assign you to subjects you teach." />
          )
        ) : null}
      </CardBody>
    </Card>
  );
}
