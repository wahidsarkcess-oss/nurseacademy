import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LibraryDangerZone, LibraryStatus } from "@/components/studio/library-controls";
import { SkillForm } from "@/components/studio/skill-form";
import { StatusBadge } from "@/components/studio/status-badge";
import { SampleBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { loadSkillForEdit } from "@/server/services/library";
import { listManagedSubjects } from "@/server/services/studio";

export const metadata: Metadata = { title: "Edit clinical skill" };

export default async function EditSkillPage({ params }: PageProps<"/studio/skills/[id]">) {
  const { id } = await params;
  const user = await requireRole("educator", "admin");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [skill, subjects] = await asCurrentUser((sql) => Promise.all([loadSkillForEdit(sql, id), listManagedSubjects(sql)]));
  if (!skill) notFound();
  const role = user.role as "educator" | "admin";
  const { id: skillId, status, isSample, usedBy, ...fields } = skill;
  return (
    <>
      <Link href="/studio/skills" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to clinical skills</Link>
      <PageHeader
        title={skill.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            {isSample ? <SampleBadge /> : null}
            <span>{usedBy === 1 ? "1 student has recorded practice" : `${usedBy} students have recorded practice`}</span>
          </span>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <Card>
          <CardBody>
            <SkillForm skillId={skillId} initial={fields} subjects={subjects.map((s) => ({ id: s.id, title: s.title }))} isAdmin={role === "admin"} />
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Status" />
            <CardBody>
              <LibraryStatus kind="skill" id={skillId} status={status} role={role} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Delete" />
            <CardBody>
              <LibraryDangerZone
                kind="skill"
                id={skillId}
                canDelete
                usedNote={usedBy > 0 ? "Students have recorded practice on this skill, so it can't be deleted. Archive it instead." : null}
              />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
