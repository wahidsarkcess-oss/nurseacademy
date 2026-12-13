import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CollectionForm } from "@/components/studio/collection-form";
import { LibraryDangerZone, LibraryStatus } from "@/components/studio/library-controls";
import { StatusBadge } from "@/components/studio/status-badge";
import { SampleBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { loadCollectionForEdit } from "@/server/services/library";
import { listManagedSubjects } from "@/server/services/studio";

export const metadata: Metadata = { title: "Edit flashcard collection" };

export default async function EditDeckPage({ params }: PageProps<"/studio/decks/[id]">) {
  const { id } = await params;
  const user = await requireRole("educator", "admin");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [deck, subjects] = await asCurrentUser((sql) => Promise.all([loadCollectionForEdit(sql, id), listManagedSubjects(sql)]));
  if (!deck) notFound();
  const role = user.role as "educator" | "admin";
  const { id: collectionId, status, isSample, studiedBy, ...fields } = deck;
  const subjectOptions = subjects.map((s) => ({ id: s.id, title: s.title }));
  if (fields.subjectId && !subjectOptions.some((s) => s.id === fields.subjectId)) {
    subjectOptions.unshift({ id: fields.subjectId, title: "Current subject (not one of yours)" });
  }
  return (
    <>
      <Link href="/studio/decks" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to flashcard collections</Link>
      <PageHeader
        title={deck.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            {isSample ? <SampleBadge /> : null}
            <span>{studiedBy === 1 ? "1 student has studied it" : `${studiedBy} students have studied it`}</span>
          </span>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <Card>
          <CardBody>
            <CollectionForm collectionId={collectionId} initial={fields} subjects={subjectOptions} isAdmin={role === "admin"} />
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Status" />
            <CardBody>
              <LibraryStatus kind="collection" id={collectionId} status={status} role={role} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Delete" />
            <CardBody>
              <LibraryDangerZone
                kind="collection"
                id={collectionId}
                canDelete={role === "admin"}
                usedNote={studiedBy > 0 ? "Students have studied this collection, so it can't be deleted. Archive it instead." : null}
              />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
