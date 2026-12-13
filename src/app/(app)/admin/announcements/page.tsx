import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import { StatusBadge } from "@/components/studio/status-badge";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { AUDIENCE_LABELS } from "@/lib/validation/announcements";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listAnnouncements } from "@/server/services/announcements";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  await requireRole("admin");
  const items = await asCurrentUser((sql) => listAnnouncements(sql));
  return (
    <>
      <PageHeader
        title="Announcements"
        description="Messages to students, educators or everyone. Publishing one for the first time sends a notification to its audience."
        actions={<LinkButton href="/admin/announcements/new" icon={<Plus className="size-4" />}>New announcement</LinkButton>}
      />
      {items.length === 0 ? (
        <EmptyState icon={<Megaphone className="size-6" />} title="No announcements yet" description="Write the first one." />
      ) : (
        <ul className="space-y-2">
          {items.map((a) => (
            <li key={a.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <Link href={`/admin/announcements/${a.id}`} className="font-medium text-navy-900 underline-offset-2 hover:underline">{a.title}</Link>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <StatusBadge status={a.status} />
                <Badge tone="slate">{AUDIENCE_LABELS[a.audience]}</Badge>
                {a.publishedAt ? <span>First published {new Date(a.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</span> : <span>Never published</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
