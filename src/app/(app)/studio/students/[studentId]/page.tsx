import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SkillNote } from "@/components/studio/skill-note";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listManagedSubjects } from "@/server/services/studio";
import { loadStudentInSubject } from "@/server/services/teaching";

export const metadata: Metadata = { title: "Student progress" };

const UUID = /^[0-9a-f-]{36}$/;
const LESSON_STATUS = { completed: ["Completed", "green"], in_progress: ["In progress", "amber"], not_started: ["Not started", "slate"] } as const;
const SKILL_STATUS: Record<string, string> = { learning: "Learning", practising: "Practising", self_assessed_competent: "Says they're competent" };

function when(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export default async function StudentProgressPage({ params, searchParams }: PageProps<"/studio/students/[studentId]">) {
  const { studentId } = await params;
  const sp = await searchParams;
  const subjectId = Array.isArray(sp.subject) ? sp.subject[0] : sp.subject;
  await requireRole("educator", "admin");
  if (!UUID.test(studentId) || !subjectId || !UUID.test(subjectId)) notFound();
  const subjects = await asCurrentUser((sql) => listManagedSubjects(sql));
  if (!subjects.some((s) => s.id === subjectId)) notFound();
  const view = await asCurrentUser((sql) => loadStudentInSubject(sql, subjectId, studentId));
  if (!view) notFound();
  const { student, subject, lessons, exams, skills } = view;
  const done = lessons.filter((l) => l.status === "completed").length;

  return (
    <>
      <Link href={`/studio/students?subject=${subject.id}`} className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to students</Link>
      <PageHeader
        title={student.name || "Name not set"}
        description={`${student.email} · ${subject.title} · enrolled ${when(student.enrolledAt)} · ${done} of ${lessons.length} lessons completed`}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Lessons" description="Published lessons in this subject, in course order." />
          <CardBody>
            {lessons.length === 0 ? (
              <p className="text-sm text-slate-600">This subject has no published lessons yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {lessons.map((l) => {
                  const [label, tone] = LESSON_STATUS[l.status];
                  return (
                    <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span>
                        <span className="font-medium text-navy-900">{l.title}</span>
                        <span className="block text-xs text-slate-500">{l.module}{l.lastViewed ? ` · last opened ${when(l.lastViewed)}` : ""}{l.minutes ? ` · ${l.minutes} min` : ""}</span>
                      </span>
                      <Badge tone={tone}>{l.status === "in_progress" ? `${label}, ${l.pct}%` : label}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Practice exams" description="Submitted exams set on this subject." />
          <CardBody>
            {exams.length === 0 ? (
              <p className="text-sm text-slate-600">No practice exams submitted for this subject yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {exams.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span>
                      <span className="font-medium text-navy-900">{e.title}</span>
                      <span className="block text-xs text-slate-500">{when(e.submittedAt)}</span>
                    </span>
                    {e.percentage === null ? null : (
                      <Badge tone={e.percentage >= e.passMark ? "green" : "red"}>{Math.round(e.percentage)}% (pass mark {e.passMark}%)</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Clinical skills" description="Skills in this subject. Students tick their own checklist; it is a self-assessment, not a sign-off." />
        <CardBody>
          {skills.length === 0 ? (
            <p className="text-sm text-slate-600">No published clinical skills belong to this subject.</p>
          ) : (
            <ul className="space-y-4">
              {skills.map((k) => (
                <li key={k.id} className="rounded-lg border border-slate-200 p-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium text-navy-900">{k.title}</span>
                    <Badge tone="slate">{k.checked} of {k.checklistItems} checklist items ticked</Badge>
                    <Badge tone="slate">{k.practiceCount === 1 ? "Practised once" : `Practised ${k.practiceCount} times`}</Badge>
                    {k.status ? <Badge tone={k.status === "self_assessed_competent" ? "green" : "amber"}>{SKILL_STATUS[k.status] ?? k.status}</Badge> : <Badge tone="slate">Not started</Badge>}
                  </div>
                  <SkillNote studentId={student.id} skillId={k.id} skillTitle={k.title} note={k.note} />
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </>
  );
}
