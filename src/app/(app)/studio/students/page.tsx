import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listManagedSubjects } from "@/server/services/studio";
import { listSubjectStudents } from "@/server/services/teaching";

export const metadata: Metadata = { title: "Students" };

function when(iso: string | null): string {
  if (!iso) return "Not yet";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export default async function StudentsPage({ searchParams }: PageProps<"/studio/students">) {
  await requireRole("educator", "admin");
  const sp = await searchParams;
  const raw = Array.isArray(sp.subject) ? sp.subject[0] : sp.subject;
  const subjects = await asCurrentUser((sql) => listManagedSubjects(sql));
  if (subjects.length === 0) {
    return (
      <>
        <PageHeader title="Students" description="Progress of the students in your subjects." />
        <EmptyState icon={<Users className="size-6" />} title="No subjects assigned to you" description="An administrator needs to assign you a subject first." />
      </>
    );
  }
  const subjectId = subjects.some((s) => s.id === raw) ? raw! : subjects[0].id;
  const { subject, lessonsTotal, students } = await asCurrentUser((sql) => listSubjectStudents(sql, subjectId));

  return (
    <>
      <PageHeader title="Students" description="Progress of the students enrolled in your subjects. You only see their work in the subject you pick." />
      <Card>
        <CardBody>
          <form action="/studio/students" className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="subject" className="mb-1 block text-sm font-medium text-slate-700">Subject</label>
              <Select id="subject" name="subject" defaultValue={subjectId} className="w-72">
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </Select>
            </div>
            <Button type="submit" variant="secondary">Show students</Button>
          </form>
        </CardBody>
      </Card>
      <p className="text-sm text-slate-500" aria-live="polite">
        {students.length === 1 ? "1 student" : `${students.length} students`} enrolled in {subject.title} · {lessonsTotal === 1 ? "1 published lesson" : `${lessonsTotal} published lessons`}
      </p>
      {students.length === 0 ? (
        <EmptyState icon={<Users className="size-6" />} title="No students enrolled yet" description="Students appear here once they enrol in this subject." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Students enrolled in {subject.title}</caption>
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-3">Student</th>
                <th scope="col" className="px-4 py-3">Lessons completed</th>
                <th scope="col" className="px-4 py-3">Time studied</th>
                <th scope="col" className="px-4 py-3">Last lesson</th>
                <th scope="col" className="px-4 py-3">Practice exams</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3">
                    <Link href={`/studio/students/${s.id}?subject=${subjectId}`} className="font-medium text-navy-900 underline-offset-2 hover:underline">
                      {s.name || "Name not set"}
                    </Link>
                    <div className="text-xs text-slate-500">{s.email}</div>
                  </td>
                  <td className="px-4 py-3">{s.lessonsCompleted} of {s.lessonsTotal}</td>
                  <td className="px-4 py-3">{s.minutes} min</td>
                  <td className="px-4 py-3">{when(s.lastActive)}</td>
                  <td className="px-4 py-3">
                    {s.exams === 0 ? "None yet" : `${s.exams} · average ${s.averagePct}% · latest ${Math.round(s.latestPct ?? 0)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
