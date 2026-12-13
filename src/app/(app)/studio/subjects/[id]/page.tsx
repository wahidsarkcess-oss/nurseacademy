import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModulesManager } from "@/components/studio/modules-manager";
import { StatusBadge } from "@/components/studio/status-badge";
import { SubjectDangerZone, SubjectStatus } from "@/components/studio/subject-controls";
import { SubjectForm } from "@/components/studio/subject-form";
import { SampleBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { loadSubjectForEdit } from "@/server/services/studio";

export const metadata: Metadata = { title: "Edit subject" };

export default async function EditSubjectPage({ params }: PageProps<"/studio/subjects/[id]">) {
  const { id } = await params;
  const user = await requireRole("educator", "admin");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const subject = await asCurrentUser((sql) => loadSubjectForEdit(sql, id));
  if (!subject) notFound();
  const role = user.role as "educator" | "admin";
  const { modules, id: subjectId, status, isSample, ...fields } = subject;

  return (
    <>
      <Link href="/studio" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to subjects</Link>
      <PageHeader
        title={subject.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            {isSample ? <SampleBadge /> : null}
            {status === "published" ? (
              <Link href={`/learn/${subject.slug}`} className="text-teal-700 underline-offset-2 hover:underline">Open as a student sees it</Link>
            ) : null}
          </span>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Modules and lessons" description="Students see modules and lessons in this order. Only published ones appear to them." />
            <CardBody>
              <ModulesManager subjectId={subjectId} modules={modules} role={role} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Subject details" />
            <CardBody>
              <SubjectForm subjectId={subjectId} initial={fields} canChangeFree={role === "admin"} />
            </CardBody>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Status" />
            <CardBody>
              <SubjectStatus subjectId={subjectId} status={status} role={role} />
            </CardBody>
          </Card>
          {role === "admin" ? (
            <Card>
              <CardHeader title="Delete" />
              <CardBody>
                <SubjectDangerZone subjectId={subjectId} title={subject.title} empty={modules.every((m) => m.lessons.length === 0)} />
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
