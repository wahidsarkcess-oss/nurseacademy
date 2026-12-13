import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { StatusBadge } from "@/components/studio/status-badge";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { REFERENCE_CATEGORY_LABELS } from "@/lib/validation/studio";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listReferencesForStudio } from "@/server/services/library";

export const metadata: Metadata = { title: "Reference tables" };

/** Administrators only: these values guide clinical decisions, so they need a named source and a reviewer. */
export default async function StudioReferencesPage() {
  await requireRole("admin");
  const tables = await asCurrentUser((sql) => listReferencesForStudio(sql));
  return (
    <>
      <PageHeader
        title="Reference tables"
        description="Normal ranges, lab values, terminology and medication information. Every table names its source, and shows “Not yet reviewed” until a qualified reviewer has checked it."
        actions={<LinkButton href="/studio/references/new" icon={<Plus className="size-4" />}>New table</LinkButton>}
      />
      {tables.length === 0 ? (
        <EmptyState icon={<BookOpen className="size-6" />} title="No reference tables yet" description="Add the first table." />
      ) : (
        <ul className="space-y-2">
          {tables.map((t) => (
            <li key={t.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <Link href={`/studio/references/${t.id}`} className="font-medium text-navy-900 underline-offset-2 hover:underline">{t.title}</Link>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <StatusBadge status={t.status} />
                <span>{REFERENCE_CATEGORY_LABELS[t.category as keyof typeof REFERENCE_CATEGORY_LABELS] ?? t.category}{t.subcategory ? ` · ${t.subcategory}` : ""}</span>
                {t.reviewedOn ? <Badge tone="green">Reviewed {t.reviewedOn}</Badge> : <Badge tone="amber">Not yet reviewed</Badge>}
                {t.isFree ? <Badge tone="green">Free plan</Badge> : null}
                {t.isSample ? <SampleBadge /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
