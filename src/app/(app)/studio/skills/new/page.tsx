import type { Metadata } from "next";
import Link from "next/link";
import { SkillForm } from "@/components/studio/skill-form";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listManagedSubjects } from "@/server/services/studio";

export const metadata: Metadata = { title: "New clinical skill" };

export default async function NewSkillPage() {
  const user = await requireRole("educator", "admin");
  const subjects = await asCurrentUser((sql) => listManagedSubjects(sql));
  const isAdmin = user.role === "admin";
  return (
    <>
      <Link href="/studio/skills" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to clinical skills</Link>
      <PageHeader title="New clinical skill" description="It starts as a draft. Students see it once an administrator publishes it." />
      {!isAdmin && subjects.length === 0 ? (
        <EmptyState title="No subjects assigned to you" description="An administrator needs to assign you a subject before you can add skills." />
      ) : (
        <Card>
          <CardBody>
            <SkillForm subjects={subjects.map((s) => ({ id: s.id, title: s.title }))} isAdmin={isAdmin} />
          </CardBody>
        </Card>
      )}
    </>
  );
}
