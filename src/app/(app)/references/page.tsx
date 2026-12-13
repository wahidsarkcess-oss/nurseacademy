import type { Metadata } from "next";
import { ReferenceBrowser } from "@/components/references/reference-browser";
import { ReferenceNotice } from "@/components/references/reference-notice";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { listReferences } from "@/server/services/references";

export const metadata: Metadata = { title: "Reference library" };

export default async function ReferencesPage(props: PageProps<"/references">) {
  await requireUser();
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const category = typeof sp.category === "string" ? sp.category : "all";
  const items = await asCurrentUser((sql) => listReferences(sql));
  return (
    <div className="space-y-6">
      <PageHeader
        title="Medical reference library"
        description="Vital signs, laboratory values, medical terminology and medication classes, all searchable."
      />
      <ReferenceNotice />
      {items.length === 0 ? (
        <EmptyState title="No reference tables published yet" description="When tables are published, they will appear here." />
      ) : (
        <ReferenceBrowser items={items} initialQuery={q} initialCategory={category} />
      )}
    </div>
  );
}
