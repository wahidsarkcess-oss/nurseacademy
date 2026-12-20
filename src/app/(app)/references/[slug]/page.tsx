import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Lock } from "lucide-react";
import { z } from "zod";
import { BookmarkButton } from "@/components/learn/bookmark-button";
import { SaveReferenceOffline } from "@/components/offline/save-offline-button";
import { ReferenceNotice } from "@/components/references/reference-notice";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { formatDate } from "@/lib/format";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { loadReference } from "@/server/services/references";

const slugSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(120);

export async function generateMetadata(props: PageProps<"/references/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  return { title: slugSchema.safeParse(slug).success ? slug.replace(/-/g, " ") : "Reference" };
}

export default async function ReferencePage(props: PageProps<"/references/[slug]">) {
  const { slug } = await props.params;
  if (!slugSchema.safeParse(slug).success) notFound();
  const user = await requireUser();
  const page = await asCurrentUser((sql) => loadReference(sql, slug));
  if (!page) notFound();

  const back = (
    <Link href="/references" className="inline-flex items-center gap-1 text-sm text-teal-700 hover:underline">
      <ArrowLeft className="size-4" aria-hidden />
      Reference library
    </Link>
  );

  if (page.kind === "locked") {
    return (
      <div className="space-y-6">
        {back}
        <PageHeader title={page.item.title} description={page.item.subcategory} />
        <Card>
          <CardBody className="flex flex-col items-center py-10 text-center">
            <Lock className="size-10 text-slate-400" aria-hidden />
            <h2 className="mt-3 text-lg font-semibold text-navy-900">This table is part of Student Pro</h2>
            <p className="mt-2 max-w-md text-sm text-slate-600">{page.item.summary}</p>
            <p className="mt-3 max-w-md text-sm text-slate-500">
              <Link href="/plans" className="font-medium text-teal-700 underline">Compare plans</Link> to see what Student Pro includes.
            </p>
          </CardBody>
        </Card>
      </div>
    );
  }

  const r = page.reference;
  const bookmarked = await asCurrentUser(async (sql) => {
    const [row] = await sql.query<{ on: boolean }>(
      "select exists (select 1 from public.bookmarks where user_id = $1 and kind = 'reference' and ref_id = $2) as on",
      [user.id, r.id],
    );
    return row?.on ?? false;
  });
  const hasUnits = r.entries.some((e) => e.unit);
  const hasNotes = r.entries.some((e) => e.note);
  const safeSource = r.sourceUrl && /^https:\/\//i.test(r.sourceUrl) ? r.sourceUrl : null;

  return (
    <div className="space-y-6">
      {back}
      <PageHeader
        title={r.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{r.subcategory}</span>
            {r.isSample ? <SampleBadge /> : null}
          </span>
        }
        actions={<BookmarkButton kind="reference" refId={r.id} bookmarked={bookmarked} />}
      />
      <ReferenceNotice />
      <SaveReferenceOffline id={r.id} slug={r.slug} />

      <Card>
        <CardBody className="space-y-5">
          <p className="text-sm text-slate-700">{r.summary}</p>
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="font-medium text-slate-500">Population</dt>
              <dd className="text-slate-900">{r.population || "Not stated"}</dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Source</dt>
              <dd className="text-slate-900">
                {safeSource ? (
                  <a href={safeSource} target="_blank" rel="noopener noreferrer" className="text-teal-700 hover:underline">
                    {r.source || safeSource}
                  </a>
                ) : (
                  r.source || "Not stated"
                )}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Date reviewed</dt>
              <dd className="text-slate-900">
                {r.reviewedOn ? formatDate(r.reviewedOn) : <Badge tone="amber">Not yet reviewed</Badge>}
              </dd>
            </div>
          </dl>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <caption className="sr-only">{r.title}</caption>
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="py-2 pr-4">
                    {r.category === "terminology" ? "Term" : r.category === "medication" ? "Topic" : "Measure"}
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    {r.category === "terminology" ? "Meaning" : r.category === "medication" ? "Detail" : "General value"}
                  </th>
                  {hasUnits ? (
                    <th scope="col" className="py-2 pr-4">
                      Unit
                    </th>
                  ) : null}
                  {hasNotes ? (
                    <th scope="col" className="py-2">
                      Note
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {r.entries.map((e, i) => (
                  <tr key={i} className="align-top">
                    <th scope="row" className="py-2 pr-4 font-medium text-navy-900">
                      {e.name}
                    </th>
                    <td className="py-2 pr-4 text-slate-800">{e.value}</td>
                    {hasUnits ? <td className="py-2 pr-4 whitespace-nowrap text-slate-700">{e.unit ?? ""}</td> : null}
                    {hasNotes ? <td className="py-2 text-slate-600">{e.note ?? ""}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {r.caution ? (
            <p className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {r.caution}
            </p>
          ) : null}
          <p className="text-xs text-slate-500">Last updated {formatDate(r.updatedAt)}</p>
        </CardBody>
      </Card>
    </div>
  );
}
