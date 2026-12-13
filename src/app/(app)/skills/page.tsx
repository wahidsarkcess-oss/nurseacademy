import type { Metadata } from "next";
import { Award, ClipboardList, Repeat } from "lucide-react";
import { StatCard } from "@/components/dashboard/stat-card";
import { ClinicalNotice } from "@/components/skills/clinical-notice";
import { SkillBrowser } from "@/components/skills/skill-browser";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { listSkills } from "@/server/services/skills";

export const metadata: Metadata = { title: "Clinical skills" };

export default async function SkillsPage() {
  const user = await requireUser();
  const skills = await asCurrentUser((sql) => listSkills(sql, user.id));
  const competent = skills.filter((s) => s.status === "self_assessed_competent").length;
  const started = skills.filter((s) => s.status).length;
  const practice = skills.reduce((n, s) => n + s.practiceCount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clinical skills centre"
        description="Step-by-step guides with rationales, competency checklists, practice mode and quick revision questions."
      />
      <ClinicalNotice />
      <section className="grid gap-4 sm:grid-cols-3" aria-label="Your skills progress">
        <StatCard label="Skills started" value={`${started} of ${skills.length}`} icon={<ClipboardList className="size-5" />} hint="Skills you have ticked items on or practised" />
        <StatCard label="Self-assessed competent" value={competent} icon={<Award className="size-5" />} hint="Your own rating, not a formal sign-off" />
        <StatCard label="Practice runs" value={practice} icon={<Repeat className="size-5" />} hint="Finished runs through practice mode" />
      </section>
      {skills.length === 0 ? (
        <EmptyState title="No skills published yet" description="When skill guides are published, they will appear here." />
      ) : (
        <SkillBrowser skills={skills} />
      )}
    </div>
  );
}
