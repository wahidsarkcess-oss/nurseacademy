import type { Metadata } from "next";
import Link from "next/link";
import { SubjectForm } from "@/components/studio/subject-form";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { requireRole } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "New subject" };

export default async function NewSubjectPage() {
  await requireRole("admin");
  return (
    <>
      <Link href="/studio" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to subjects</Link>
      <PageHeader title="New subject" description="It starts as a draft that only staff can see. Add modules and lessons, then publish it." />
      <Card>
        <CardBody>
          <SubjectForm canChangeFree />
        </CardBody>
      </Card>
    </>
  );
}
