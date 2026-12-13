import type { Metadata } from "next";
import { NotificationList } from "@/components/notifications/notification-list";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = await asCurrentUser((sql) =>
    sql.query<{ id: string; kind: string; title: string; body: string; link: string; read_at: string | null; created_at: string }>(
      `select id, kind, title, body, link, read_at::text, created_at::text from public.notifications
       where user_id = $1 order by created_at desc limit 100`,
      [user.id],
    ),
  );
  const announcements = await asCurrentUser((sql) =>
    sql.query<{ id: string; title: string; body: string; published_at: string }>(
      `select id, title, body, coalesce(published_at, created_at)::text as published_at from public.announcements where status = 'published'
       order by coalesce(published_at, created_at) desc limit 5`,
    ),
  );
  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" description="Updates about your study, practice results and announcements." />
      {announcements.length ? (
        <section aria-labelledby="announcements-heading" className="space-y-3">
          <h2 id="announcements-heading" className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Announcements
          </h2>
          {announcements.map((a) => (
            <Card key={a.id} className="border-l-4 border-l-teal-500">
              <CardBody>
                <p className="font-semibold text-navy-900">{a.title}</p>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{a.body}</p>
                <p className="mt-2 text-xs text-slate-400">
                  {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Africa/Accra" }).format(new Date(a.published_at))}
                </p>
              </CardBody>
            </Card>
          ))}
        </section>
      ) : null}
      <NotificationList
        items={items.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, read: Boolean(n.read_at), createdAt: n.created_at }))}
      />
    </div>
  );
}
