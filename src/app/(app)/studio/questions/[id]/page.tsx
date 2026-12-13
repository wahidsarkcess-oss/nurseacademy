import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { QuestionDangerZone, QuestionStatus } from "@/components/studio/question-controls";
import { QuestionForm } from "@/components/studio/question-form";
import { StatusBadge } from "@/components/studio/status-badge";
import { SampleBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listManagedSubjects, loadQuestionForEdit } from "@/server/services/studio";

export const metadata: Metadata = { title: "Edit question" };

export default async function EditQuestionPage({ params }: PageProps<"/studio/questions/[id]">) {
  const { id } = await params;
  const user = await requireRole("educator", "admin");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [question, subjects] = await asCurrentUser((sql) => Promise.all([loadQuestionForEdit(sql, id), listManagedSubjects(sql)]));
  if (!question) notFound();
  const role = user.role as "educator" | "admin";
  const { id: questionId, status, isSample, usedInAttempts, ...fields } = question;

  return (
    <>
      <Link href="/studio/questions" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to the question bank</Link>
      <PageHeader
        title="Edit question"
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            {isSample ? <SampleBadge /> : null}
            <span>{usedInAttempts === 1 ? "Answered in 1 exam attempt" : `Answered in ${usedInAttempts} exam attempts`}</span>
          </span>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <Card>
          <CardBody>
            {usedInAttempts > 0 ? (
              <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                Students have already answered this question. Fix mistakes here, but if you change what it asks, archive it and write a new one so their past results still make sense.
              </p>
            ) : null}
            <QuestionForm questionId={questionId} subjects={subjects.map((s) => ({ id: s.id, title: s.title }))} initial={fields} canChangeFree={role === "admin"} />
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Status" />
            <CardBody>
              <QuestionStatus questionId={questionId} status={status} role={role} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Delete" />
            <CardBody>
              <QuestionDangerZone questionId={questionId} used={usedInAttempts > 0} />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
