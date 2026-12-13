import type { Metadata } from "next";
import Link from "next/link";
import { CollectionForm } from "@/components/studio/collection-form";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listManagedSubjects } from "@/server/services/studio";

export const metadata: Metadata = { title: "New flashcard collection" };

export default async function NewDeckPage() {
  const user = await requireRole("educator", "admin");
  const subjects = await asCurrentUser((sql) => listManagedSubjects(sql));
  return (
    <>
      <Link href="/studio/decks" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to flashcard collections</Link>
      <PageHeader title="New flashcard collection" description="It starts as a draft. Students see it once an administrator publishes it." />
      <Card>
        <CardBody>
          <CollectionForm subjects={subjects.map((s) => ({ id: s.id, title: s.title }))} isAdmin={user.role === "admin"} />
        </CardBody>
      </Card>
    </>
  );
}
