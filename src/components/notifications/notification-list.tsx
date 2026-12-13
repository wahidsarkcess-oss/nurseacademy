"use client";

import { BellOff, Check, CheckCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { deleteNotificationAction, markAllNotificationsReadAction, markNotificationReadAction } from "@/server/actions/notifications";

type Item = { id: string; kind: string; title: string; body: string; link: string; read: boolean; createdAt: string };

const kindLabel: Record<string, string> = {
  new_lessons: "New lesson",
  study_reminders: "Study reminder",
  exam_results: "Practice exam",
  announcements: "Announcement",
  learning_goals: "Learning goal",
  revision_reminders: "Revision",
};

function when(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Accra" }).format(new Date(iso));
}

export function NotificationList({ items }: { items: Item[] }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const unread = items.filter((i) => !i.read).length;
  const shown = filter === "unread" ? items.filter((i) => !i.read) : items;

  const act = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.show(res.error ?? "That did not work.", "error");
      else if (res.message) toast.show(res.message);
    });

  return (
    <section aria-labelledby="notifications-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="notifications-heading" className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Your notifications {unread ? `· ${unread} unread` : ""}
        </h2>
        <div className="flex gap-2">
          <div role="group" aria-label="Filter notifications" className="flex rounded-xl border border-slate-200 bg-white p-0.5 text-sm">
            {(["all", "unread"] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={cn("rounded-lg px-3 py-1", filter === f ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-slate-50")}
              >
                {f === "all" ? "All" : "Unread"}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" disabled={!unread} loading={pending} icon={<CheckCheck className="size-4" aria-hidden />} onClick={() => act(markAllNotificationsReadAction)}>
            Mark all as read
          </Button>
        </div>
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={<BellOff className="size-8" aria-hidden />} title={filter === "unread" ? "No unread notifications" : "No notifications yet"} />
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {shown.map((n) => (
              <li key={n.id} className={cn("flex gap-3 p-4", !n.read && "bg-teal-50/40")}>
                <span className={cn("mt-2 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-teal-500")} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-teal-700">{kindLabel[n.kind] ?? "Update"}</p>
                  <p className="font-medium text-navy-900">
                    {n.link ? (
                      <Link href={n.link} className="hover:underline" onClick={() => !n.read && act(() => markNotificationReadAction(n.id))}>
                        {n.title}
                      </Link>
                    ) : (
                      n.title
                    )}
                    {!n.read ? <span className="sr-only"> (unread)</span> : null}
                  </p>
                  {n.body ? <p className="mt-0.5 text-sm text-slate-600">{n.body}</p> : null}
                  <p className="mt-1 text-xs text-slate-400">{when(n.createdAt)}</p>
                </div>
                <div className="flex shrink-0 items-start gap-1">
                  {!n.read ? (
                    <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-teal-700" aria-label={`Mark "${n.title}" as read`} onClick={() => act(() => markNotificationReadAction(n.id))}>
                      <Check className="size-4" />
                    </button>
                  ) : null}
                  <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Delete "${n.title}"`} onClick={() => act(() => deleteNotificationAction(n.id))}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
