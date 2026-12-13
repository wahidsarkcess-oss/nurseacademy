import type { Metadata } from "next";
import Link from "next/link";
import { ReferenceForm } from "@/components/studio/reference-form";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { requireRole } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "New reference table" };

export default async function NewReferencePage() {
  await requireRole("admin");
  return (
    <>
      <Link href="/studio/references" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to reference tables</Link>
      <PageHeader title="New reference table" description="It starts as a draft. Students see it once you publish it." />
      <Card>
        <CardBody>
          <ReferenceForm />
        </CardBody>
      </Card>
    </>
  );
}
