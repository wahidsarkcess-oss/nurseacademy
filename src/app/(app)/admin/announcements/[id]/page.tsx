import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnnouncementEditor } from "@/components/admin/announcement-editor";
import { StatusBadge } from "@/components/studio/status-badge";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { loadAnnouncement } from "@/server/services/announcements";

export const metadata: Metadata = { title: "Edit announcement" };

export default async function EditAnnouncementPage({ params }: PageProps<"/admin/announcements/[id]">) {
  const { id } = await params;
  await requireRole("admin");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const a = await asCurrentUser((sql) => loadAnnouncement(sql, id));
  if (!a) notFound();
  return (
    <>
      <Link href="/admin/announcements" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to announcements</Link>
      <PageHeader title={a.title} description={<StatusBadge status={a.status} />} />
      <Card>
        <CardBody>
          <AnnouncementEditor
            announcementId={a.id}
            initial={{ title: a.title, body: a.body, audience: a.audience }}
            status={a.status}
            everPublished={Boolean(a.publishedAt)}
          />
        </CardBody>
      </Card>
    </>
  );
}
