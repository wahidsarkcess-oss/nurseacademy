import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import { AuditTable, entityLabel } from "@/components/admin/audit-table";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { asCurrentUser } from "@/server/auth/current-user";
import { AUDIT_PER_PAGE, listAuditLog } from "@/server/services/admin";

export const metadata: Metadata = { title: "Audit log" };

export default async function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const rawPage = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  const page = Math.max(1, Number.parseInt(rawPage ?? "", 10) || 1);
  const { entries, total, entityTypes } = await asCurrentUser((sql) =>
    listAuditLog(sql, { entityType: rawType && /^[a-z_]{1,40}$/.test(rawType) ? rawType : null, page }),
  );
  const type = rawType && entityTypes.includes(rawType) ? rawType : "";
  const pages = Math.max(1, Math.ceil(total / AUDIT_PER_PAGE));

  function pageHref(p: number) {
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return (s ? `/admin/audit?${s}` : "/admin/audit") as "/admin/audit";
  }

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every change to content, roles and account status made by a signed-in person. Entries can't be edited or deleted from the app."
      />
      <Card>
        <CardBody>
          <form action="/admin/audit" className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="type" className="mb-1 block text-sm font-medium text-slate-700">What changed</label>
              <Select id="type" name="type" defaultValue={type} className="w-56">
                <option value="">Everything</option>
                {entityTypes.map((t) => <option key={t} value={t}>{entityLabel(t)}</option>)}
              </Select>
            </div>
            <Button type="submit" variant="secondary">Filter</Button>
            {type ? <Link href="/admin/audit" className={buttonClasses("ghost")}>Clear</Link> : null}
          </form>
        </CardBody>
      </Card>
      <Card>
        <CardBody>
          {entries.length ? (
            <AuditTable entries={entries} />
          ) : (
            <EmptyState icon={<ScrollText className="size-6" />} title="No entries" description="Nothing has been recorded for this filter yet." />
          )}
        </CardBody>
      </Card>
      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={pageHref(page - 1)} className={buttonClasses("secondary", "sm")}>Newer</Link> : <span />}
          <span className="text-slate-500">Page {Math.min(page, pages)} of {pages}</span>
          {page < pages ? <Link href={pageHref(page + 1)} className={buttonClasses("secondary", "sm")}>Older</Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}
