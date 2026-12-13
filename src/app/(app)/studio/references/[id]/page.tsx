import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LibraryDangerZone, LibraryStatus } from "@/components/studio/library-controls";
import { ReferenceForm } from "@/components/studio/reference-form";
import { StatusBadge } from "@/components/studio/status-badge";
import { SampleBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { loadReferenceForEdit } from "@/server/services/library";

export const metadata: Metadata = { title: "Edit reference table" };

export default async function EditReferencePage({ params }: PageProps<"/studio/references/[id]">) {
  const { id } = await params;
  await requireRole("admin");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const table = await asCurrentUser((sql) => loadReferenceForEdit(sql, id));
  if (!table) notFound();
  const { id: referenceId, status, isSample, ...fields } = table;
  return (
    <>
      <Link href="/studio/references" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to reference tables</Link>
      <PageHeader
        title={table.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            {isSample ? <SampleBadge /> : null}
          </span>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <Card>
          <CardBody>
            <ReferenceForm referenceId={referenceId} initial={fields} />
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Status" />
            <CardBody>
              <LibraryStatus kind="reference" id={referenceId} status={status} role="admin" />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Delete" />
            <CardBody>
              <LibraryDangerZone kind="reference" id={referenceId} canDelete usedNote={null} />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
