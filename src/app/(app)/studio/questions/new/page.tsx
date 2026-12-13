import type { Metadata } from "next";
import Link from "next/link";
import { QuestionForm } from "@/components/studio/question-form";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listManagedSubjects } from "@/server/services/studio";

export const metadata: Metadata = { title: "New question" };

export default async function NewQuestionPage({ searchParams }: PageProps<"/studio/questions/new">) {
  const user = await requireRole("educator", "admin");
  const sp = await searchParams;
  const subjects = await asCurrentUser((sql) => listManagedSubjects(sql));
  const wanted = typeof sp.subject === "string" ? sp.subject : "";
  const subjectId = subjects.some((s) => s.id === wanted) ? wanted : (subjects[0]?.id ?? "");

  return (
    <>
      <Link href="/studio/questions" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to the question bank</Link>
      <PageHeader title="New question" description="It starts as a draft. Students only see it once it is published." />
      {subjects.length === 0 ? (
        <EmptyState title="No subjects to add questions to" description="An administrator needs to assign you a subject first." />
      ) : (
        <Card>
          <CardBody>
            <QuestionForm subjects={subjects.map((s) => ({ id: s.id, title: s.title }))} initial={{ subjectId }} canChangeFree={user.role === "admin"} />
          </CardBody>
        </Card>
      )}
    </>
  );
}
