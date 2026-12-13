import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Lock } from "lucide-react";
import { z } from "zod";
import { BookmarkButton } from "@/components/learn/bookmark-button";
import { ClinicalNotice } from "@/components/skills/clinical-notice";
import { PracticeMode } from "@/components/skills/practice-mode";
import { SkillChecklist } from "@/components/skills/skill-checklist";
import { SkillQuiz } from "@/components/skills/skill-quiz";
import { SampleBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { formatDate } from "@/lib/format";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { loadSkill } from "@/server/services/skills";

const slugSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(120);

export async function generateMetadata(props: PageProps<"/skills/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  return { title: slugSchema.safeParse(slug).success ? slug.replace(/-/g, " ") : "Skill" };
}

function List({ items }: { items: string[] }) {
  if (!items.length) return <p className="text-sm text-slate-500">None listed.</p>;
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-slate-800">
      {items.map((i, n) => (
        <li key={n}>{i}</li>
      ))}
    </ul>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h2 id={id} className="text-lg font-semibold text-navy-900">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default async function SkillPage(props: PageProps<"/skills/[slug]">) {
  const { slug } = await props.params;
  if (!slugSchema.safeParse(slug).success) notFound();
  const user = await requireUser();
  const page = await asCurrentUser((sql) => loadSkill(sql, user.id, slug));
  if (!page) notFound();

  const back = (
    <Link href="/skills" className="inline-flex items-center gap-1 text-sm text-teal-700 hover:underline">
      <ArrowLeft className="size-4" aria-hidden />
      All clinical skills
    </Link>
  );

  if (page.kind === "locked") {
    return (
      <div className="space-y-6">
        {back}
        <PageHeader title={page.title} description={page.category} />
        <Card>
          <CardBody className="flex flex-col items-center py-10 text-center">
            <Lock className="size-10 text-slate-400" aria-hidden />
            <h2 className="mt-3 text-lg font-semibold text-navy-900">This skill guide is part of Student Pro</h2>
            <p className="mt-2 max-w-md text-sm text-slate-600">{page.purpose}</p>
            <p className="mt-3 max-w-md text-sm text-slate-500">
              Free skill guides are open to you now. <Link href="/plans" className="font-medium text-teal-700 underline">Compare plans</Link> to see what Student Pro includes.
            </p>
          </CardBody>
        </Card>
      </div>
    );
  }

  const skill = page.skill;
  const bookmarked = await asCurrentUser(async (sql) => {
    const [row] = await sql.query<{ on: boolean }>(
      "select exists (select 1 from public.bookmarks where user_id = $1 and kind = 'skill' and ref_id = $2) as on",
      [user.id, skill.id],
    );
    return row?.on ?? false;
  });

  return (
    <div className="space-y-6">
      {back}
      <PageHeader
        title={skill.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{skill.category}</span>
            {skill.isSample ? <SampleBadge /> : null}
            <span className="text-xs text-slate-500">Last updated {formatDate(skill.updatedAt)}</span>
          </span>
        }
        actions={<BookmarkButton kind="skill" refId={skill.id} bookmarked={bookmarked} />}
      />
      <ClinicalNotice />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardBody className="space-y-6">
            <Section id="definition" title="Definition">
              <p className="text-sm text-slate-800">{skill.definition}</p>
            </Section>
            <Section id="purpose" title="Purpose">
              <p className="text-sm text-slate-800">{skill.purpose}</p>
            </Section>
            <Section id="indications" title="Indications">
              <List items={skill.indications} />
            </Section>
            <Section id="contraindications" title="Contraindications and precautions">
              <List items={skill.contraindications} />
            </Section>
            <Section id="equipment" title="Equipment">
              <List items={skill.equipment} />
            </Section>
            <Section id="preparation" title="Preparation">
              <List items={skill.preparation} />
            </Section>
            <Section id="procedure" title="Step-by-step procedure">
              <ol className="space-y-3">
                {skill.steps.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-semibold text-teal-800">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-sm text-slate-900">{s.step}</p>
                      <p className="mt-1 text-sm text-slate-600">
                        <span className="font-medium">Rationale: </span>
                        {s.rationale}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Section>
            <Section id="infection" title="Infection prevention">
              <List items={skill.infectionPrevention} />
            </Section>
            <Section id="complications" title="Possible complications">
              <List items={skill.complications} />
            </Section>
            <Section id="documentation" title="Documentation">
              <p className="text-sm text-slate-800">{skill.documentation}</p>
            </Section>
            <Section id="evaluation" title="Evaluation">
              <p className="text-sm text-slate-800">{skill.evaluation}</p>
            </Section>
            <Section id="references" title="References">
              <ul className="space-y-2 text-sm text-slate-700">
                {skill.references.map((r, i) => {
                  const url = r.url && /^https:\/\//i.test(r.url) ? r.url : null;
                  return (
                    <li key={i}>
                      {url ? (
                        <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-teal-700 hover:underline">
                          {r.title}
                        </a>
                      ) : (
                        <span className="font-medium">{r.title}</span>
                      )}
                      {r.note ? <span className="text-slate-500"> ({r.note})</span> : null}
                    </li>
                  );
                })}
              </ul>
              <p className="flex gap-2 text-xs text-slate-500">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                These references point to general sources. Check the current edition and your institution&apos;s own procedure policy,
                which takes priority.
              </p>
            </Section>
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Competency checklist" description="Track your own progress on this skill." />
            <CardBody>
              <SkillChecklist
                skillId={skill.id}
                items={skill.checklist}
                initialChecked={skill.competency?.checkedItems ?? []}
                initialStatus={skill.competency?.status ?? null}
              />
              {skill.competency?.educatorNote ? (
                <div className="mt-4 rounded-xl bg-navy-50 px-3 py-2 text-sm text-navy-900">
                  <p className="font-semibold">Note from your educator</p>
                  <p className="whitespace-pre-wrap">{skill.competency.educatorNote}</p>
                </div>
              ) : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Practice mode" description="Walk through the steps and test yourself on each rationale." />
            <CardBody>
              <PracticeMode skillId={skill.id} steps={skill.steps} initialCount={skill.competency?.practiceCount ?? 0} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Revision questions" description="A quick self-check. Nothing is saved." />
            <CardBody>
              <SkillQuiz items={skill.quiz} />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
