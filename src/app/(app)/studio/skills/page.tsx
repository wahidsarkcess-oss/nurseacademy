import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Stethoscope } from "lucide-react";
import { StatusBadge } from "@/components/studio/status-badge";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listSkillsForStudio } from "@/server/services/library";
import { listManagedSubjects } from "@/server/services/studio";

export const metadata: Metadata = { title: "Clinical skills" };

export default async function StudioSkillsPage() {
  const user = await requireRole("educator", "admin");
  const [skills, subjects] = await asCurrentUser((sql) => Promise.all([listSkillsForStudio(sql), listManagedSubjects(sql)]));
  const canAdd = user.role === "admin" || subjects.length > 0;
  return (
    <>
      <PageHeader
        title="Clinical skills"
        description="Procedures with steps, rationales and a competency checklist. Educators edit the skills in their subjects; administrators publish."
        actions={canAdd ? <LinkButton href="/studio/skills/new" icon={<Plus className="size-4" />}>New skill</LinkButton> : null}
      />
      {skills.length === 0 ? (
        <EmptyState icon={<Stethoscope className="size-6" />} title="No skills yet" description="Add the first clinical skill." />
      ) : (
        <ul className="space-y-2">
          {skills.map((k) => (
            <li key={k.id} className="rounded-xl border border-slate-200 bg-white p-4">
              {k.canEdit ? (
                <Link href={`/studio/skills/${k.id}`} className="font-medium text-navy-900 underline-offset-2 hover:underline">{k.title}</Link>
              ) : (
                <span className="font-medium text-navy-900">{k.title}</span>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <StatusBadge status={k.status} />
                <span>{k.category}{k.subject ? ` · ${k.subject}` : " · No subject"}</span>
                {k.isFree ? <Badge tone="green">Free plan</Badge> : null}
                {k.isSample ? <SampleBadge /> : null}
                {k.canEdit ? null : <span>Not in your subjects</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
