import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { UserRow } from "@/components/admin/user-row";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { Button, buttonClasses } from "@/components/ui/button";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listSubjectOptions, listUsers, ROLE_LABELS, ROLES, USERS_PER_PAGE, type Role } from "@/server/services/admin";

export const metadata: Metadata = { title: "People" };

function pick(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireRole("admin");
  const sp = await searchParams;
  const query = pick(sp.q).slice(0, 100);
  const roleParam = pick(sp.role);
  const role = (ROLES as readonly string[]).includes(roleParam) ? (roleParam as Role) : null;
  const statusParam = pick(sp.status);
  const status = statusParam === "active" || statusParam === "inactive" ? statusParam : null;
  const page = Math.max(1, Number.parseInt(pick(sp.page), 10) || 1);

  const [{ users, total }, subjects] = await asCurrentUser((sql) =>
    Promise.all([listUsers(sql, { query, role, status, page }), listSubjectOptions(sql)]),
  );
  const pages = Math.max(1, Math.ceil(total / USERS_PER_PAGE));
  const filtered = Boolean(query || role || status);

  function pageHref(p: number) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (role) params.set("role", role);
    if (status) params.set("status", status);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return (s ? `/admin/users?${s}` : "/admin/users") as "/admin/users";
  }

  return (
    <>
      <PageHeader
        title="People"
        description="Change roles, deactivate accounts and choose which subjects each educator looks after. You can't remove your own admin role or deactivate yourself."
      />
      <Card>
        <CardBody>
          <form className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem_auto] sm:items-end" role="search" action="/admin/users">
            <div>
              <label htmlFor="q" className="mb-1 block text-sm font-medium text-slate-700">Name or email</label>
              <Input id="q" name="q" defaultValue={query} maxLength={100} placeholder="Search people" />
            </div>
            <div>
              <label htmlFor="role" className="mb-1 block text-sm font-medium text-slate-700">Role</label>
              <Select id="role" name="role" defaultValue={role ?? ""}>
                <option value="">All roles</option>
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </Select>
            </div>
            <div>
              <label htmlFor="status" className="mb-1 block text-sm font-medium text-slate-700">Status</label>
              <Select id="status" name="status" defaultValue={status ?? ""}>
                <option value="">Any status</option>
                <option value="active">Active</option>
                <option value="inactive">Deactivated</option>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="secondary">Filter</Button>
              {filtered ? <Link href="/admin/users" className={buttonClasses("ghost")}>Clear</Link> : null}
            </div>
          </form>
        </CardBody>
      </Card>

      <p className="text-sm text-slate-500" aria-live="polite">
        {total === 1 ? "1 person" : `${total} people`}{filtered ? " match" : ""}
      </p>

      {users.length === 0 ? (
        <EmptyState icon={<Users className="size-6" />} title="No one matches" description="Try a different name, role or status." />
      ) : (
        <ul className="space-y-3">
          {users.map((u) => (
            <li key={u.id}>
              <UserRow user={u} isSelf={u.id === me.id} subjects={subjects} />
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={pageHref(page - 1)} className={buttonClasses("secondary", "sm")}>Previous</Link> : <span />}
          <span className="text-slate-500">Page {Math.min(page, pages)} of {pages}</span>
          {page < pages ? <Link href={pageHref(page + 1)} className={buttonClasses("secondary", "sm")}>Next</Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}
