import type { Metadata } from "next";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { CatalogueBrowser } from "@/components/learn/catalogue-browser";
import { CurriculumNotice } from "@/components/learn/curriculum-notice";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { loadBookmarks, loadCatalogue } from "@/server/services/learning";

export const metadata: Metadata = { title: "Learning centre" };

export default async function LearnPage() {
  const user = await requireUser();
  const [subjects, bookmarks] = await asCurrentUser(async (sql) => [await loadCatalogue(sql, user.id), await loadBookmarks(sql, user.id)] as const);
  const learnBookmarks = bookmarks.filter((b) => b.href.startsWith("/learn/")).slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learning centre"
        description="Subjects arranged by level and semester. Open a subject to see its modules and lessons."
      />
      <CurriculumNotice />
      {subjects.length === 0 ? (
        <EmptyState title="No subjects published yet" description="When an educator or administrator publishes a subject, it will appear here." />
      ) : (
        <CatalogueBrowser subjects={subjects} />
      )}
      <Card>
        <CardHeader title="Your bookmarks" icon={<Bookmark className="size-5" aria-hidden />} description="Lessons and subjects you saved." />
        <CardBody>
          {learnBookmarks.length === 0 ? (
            <p className="text-sm text-slate-500">Nothing bookmarked yet. Use the bookmark button on a subject or lesson to save it here.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {learnBookmarks.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-2">
                  <Link href={b.href} className="text-sm font-medium text-navy-900 hover:text-teal-700 hover:underline">
                    {b.title}
                  </Link>
                  <span className="text-xs capitalize text-slate-400">{b.kind}</span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
