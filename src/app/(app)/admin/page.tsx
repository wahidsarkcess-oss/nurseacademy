import type { Metadata } from "next";
import Link from "next/link";
import { GraduationCap, ShieldCheck, UserRound, UserX } from "lucide-react";
import { STUDIO_SECTIONS } from "@/components/studio/sections";
import { ADMIN_SECTIONS } from "@/components/admin/sections";
import { AuditTable } from "@/components/admin/audit-table";
import { StatCard } from "@/components/dashboard/stat-card";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser } from "@/server/auth/current-user";
import { loadAdminOverview } from "@/server/services/admin";

export const metadata: Metadata = { title: "Administration" };

export default async function AdminOverviewPage() {
  const o = await asCurrentUser((sql) => loadAdminOverview(sql));
  const linked = new Set<string>([...ADMIN_SECTIONS, ...STUDIO_SECTIONS].map((s) => s.href));
  return (
    <>
      <PageHeader title="Administration" description="People, content and the record of changes. Every change made here is checked again by the database and written to the audit log." />
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="People">
        <StatCard label="Students" value={o.people.student} icon={<UserRound className="size-5" />} />
        <StatCard label="Educators" value={o.people.educator} icon={<GraduationCap className="size-5" />} />
        <StatCard label="Administrators" value={o.people.admin} icon={<ShieldCheck className="size-5" />} />
        <StatCard label="Deactivated accounts" value={o.inactive} icon={<UserX className="size-5" />} />
      </section>
      <div className="grid gap-6 xl:grid-cols-[22rem_1fr]">
        <Card>
          <CardHeader title="Content" description="Published items, and drafts or items in review." />
          <CardBody>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="py-1 font-medium">Type</th>
                  <th className="py-1 text-right font-medium">Published</th>
                  <th className="py-1 text-right font-medium">Drafts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {o.content.map((c) => (
                  <tr key={c.kind}>
                    <td className="py-2">
                      {linked.has(c.href) ? (
                        <Link href={c.href} className="text-teal-700 underline-offset-2 hover:underline">{c.label}</Link>
                      ) : (
                        c.label
                      )}
                    </td>
                    <td className="py-2 text-right">{c.published}</td>
                    <td className="py-2 text-right">{c.drafts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="Recent changes"
            description="The latest entries in the audit log."
            action={<Link href="/admin/audit" className="text-sm text-teal-700 underline-offset-2 hover:underline">Full log</Link>}
          />
          <CardBody>
            {o.recentAudit.length ? <AuditTable entries={o.recentAudit} /> : <p className="text-sm text-slate-500">No changes have been recorded yet.</p>}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
