import type { Metadata } from "next";
import Link from "next/link";
import { AnnouncementEditor } from "@/components/admin/announcement-editor";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { requireRole } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "New announcement" };

export default async function NewAnnouncementPage() {
  await requireRole("admin");
  return (
    <>
      <Link href="/admin/announcements" className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to announcements</Link>
      <PageHeader title="New announcement" description="It's saved as a draft. Nobody sees it or gets a notification until you publish it." />
      <Card>
        <CardBody>
          <AnnouncementEditor />
        </CardBody>
      </Card>
    </>
  );
}
