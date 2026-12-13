import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { StatusBadge } from "@/components/studio/status-badge";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listManagedSubjects } from "@/server/services/studio";

export const metadata: Metadata = { title: "Content studio" };

export default async function StudioHomePage() {
  const user = await requireRole("educator", "admin");
  const subjects = await asCurrentUser((sql) => listManagedSubjects(sql));
  const isAdmin = user.role === "admin";
  return (
    <>
      <PageHeader
        title="Content studio"
        description={
          isAdmin
            ? "Write and organise subjects, modules and lessons. Educators prepare content in draft and send it for review; you publish it."
            : "The subjects you look after. Write lessons and questions as drafts and send them for review; an administrator publishes them."
        }
        actions={isAdmin ? <LinkButton href="/studio/subjects/new" icon={<Plus className="size-4" />}>New subject</LinkButton> : null}
      />
      {subjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-6" />}
          title="No subjects assigned yet"
          description="An administrator chooses which subjects you look after. Once they do, the subjects appear here."
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {subjects.map((s) => (
            <li key={s.id}>
              <Card className="h-full">
                <CardBody className="flex h-full flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link href={`/studio/subjects/${s.id}`} className="font-semibold text-navy-900 underline-offset-2 hover:underline">
                        {s.title}
                      </Link>
                      <p className="text-xs text-slate-500">{s.category}</p>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <StatusBadge status={s.status} />
                      {s.isSample ? <SampleBadge /> : null}
                      {s.isFree ? <Badge tone="teal">Free plan</Badge> : null}
                    </div>
                  </div>
                  <p className="text-sm text-slate-600">
                    {s.modules} {s.modules === 1 ? "module" : "modules"} · {s.lessons} {s.lessons === 1 ? "lesson" : "lessons"} ({s.published} published
                    {s.drafts ? `, ${s.drafts} in draft or review` : ""}) · {s.questions} {s.questions === 1 ? "question" : "questions"}
                  </p>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
