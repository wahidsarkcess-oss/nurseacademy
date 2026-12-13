import "server-only";
import type { Sql } from "@/server/db";
import { ROLES, ROLE_LABELS, type AdminUser, type Role, type SubjectOption } from "@/lib/admin";

export { ROLES, ROLE_LABELS, type AdminUser, type Role, type SubjectOption };

/**
 * Administration: people, roles, educator assignments and the audit log.
 * Every query runs as the signed-in administrator under Row Level Security,
 * and role or status changes go through audited database functions that
 * check `is_admin()` themselves, so a page check is never the only guard.
 */

export class AdminError extends Error {
  constructor(public readonly code: "forbidden" | "not_found" | "invalid", message: string) {
    super(message);
    this.name = "AdminError";
  }
}

/** Turns the database's permission and validation errors into plain messages. */
export function toAdminError(err: unknown): AdminError | null {
  const e = err as { code?: string; message?: string };
  if (e?.code === "42501") return new AdminError("forbidden", e.message ?? "You do not have permission to do that.");
  if (e?.code === "P0002") return new AdminError("not_found", "That person was not found.");
  if (e?.code === "22023") return new AdminError("invalid", e.message ?? "That change is not allowed.");
  return null;
}



export type UserFilter = { query?: string; role?: Role | null; status?: "active" | "inactive" | null; page?: number };
export const USERS_PER_PAGE = 25;
export const AUDIT_PER_PAGE = 50;

function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function listUsers(sql: Sql, filter: UserFilter = {}): Promise<{ users: AdminUser[]; total: number }> {
  const params: unknown[] = [];
  const where: string[] = [];
  const q = filter.query?.trim();
  if (q) {
    params.push(likePattern(q));
    where.push(`(p.email ilike $${params.length} or p.full_name ilike $${params.length})`);
  }
  if (filter.role) {
    params.push(filter.role);
    where.push(`p.role = $${params.length}`);
  }
  if (filter.status) where.push(filter.status === "active" ? "p.is_active" : "not p.is_active");
  const whereSql = where.length ? `where ${where.join(" and ")}` : "";
  const [count] = await sql.query<{ n: number }>(`select count(*)::int as n from public.profiles p ${whereSql}`, params);
  const page = Math.max(1, filter.page ?? 1);
  const rows = await sql.query<{
    id: string; email: string; full_name: string; role: Role; is_active: boolean; is_demo: boolean; plan: string;
    created_at: string; last_active_at: string | null; subjects: { id: string; title: string }[] | null;
  }>(
    `select p.id, p.email, p.full_name, p.role, p.is_active, p.is_demo,
            coalesce((select s.plan::text from public.subscriptions s
                      where s.user_id = p.id and s.status in ('active', 'trialing', 'demo')
                        and (s.current_period_end is null or s.current_period_end > now())
                      order by case s.plan::text when 'institution' then 0 when 'pro' then 1 else 2 end limit 1), 'free') as plan,
            p.created_at::text, p.last_active_at::text,
            (select json_agg(json_build_object('id', s.id, 'title', s.title) order by s.title)
             from public.subject_educators se join public.subjects s on s.id = se.subject_id
             where se.educator_id = p.id) as subjects
     from public.profiles p ${whereSql}
     order by p.created_at desc
     limit ${USERS_PER_PAGE} offset ${(page - 1) * USERS_PER_PAGE}`,
    params,
  );
  return {
    total: count?.n ?? 0,
    users: rows.map((r) => ({
      id: r.id,
      email: r.email,
      fullName: r.full_name,
      role: r.role,
      isActive: r.is_active,
      isDemo: r.is_demo,
      plan: r.plan,
      createdAt: r.created_at,
      lastActiveAt: r.last_active_at,
      subjects: r.subjects ?? [],
    })),
  };
}

export async function setUserRole(sql: Sql, userId: string, role: Role): Promise<void> {
  try {
    await sql.query("select public.admin_set_user_role($1, $2)", [userId, role]);
  } catch (err) {
    throw toAdminError(err) ?? err;
  }
}

export async function setUserActive(sql: Sql, userId: string, active: boolean): Promise<void> {
  try {
    await sql.query("select public.admin_set_user_active($1, $2)", [userId, active]);
  } catch (err) {
    throw toAdminError(err) ?? err;
  }
}

/** Assigns an educator to a subject. Only people with the educator role can be assigned. */
export async function assignEducator(sql: Sql, educatorId: string, subjectId: string): Promise<void> {
  const [person] = await sql.query<{ role: string }>("select role from public.profiles where id = $1", [educatorId]);
  if (!person) throw new AdminError("not_found", "That person was not found.");
  if (person.role !== "educator") throw new AdminError("invalid", "Only educators can be assigned to subjects. Change their role first.");
  const [subject] = await sql.query("select 1 from public.subjects where id = $1", [subjectId]);
  if (!subject) throw new AdminError("not_found", "That subject was not found.");
  try {
    await sql.query(
      "insert into public.subject_educators (subject_id, educator_id) values ($1, $2) on conflict do nothing",
      [subjectId, educatorId],
    );
  } catch (err) {
    throw toAdminError(err) ?? err;
  }
}

export async function unassignEducator(sql: Sql, educatorId: string, subjectId: string): Promise<void> {
  const rows = await sql.query(
    "delete from public.subject_educators where subject_id = $1 and educator_id = $2 returning subject_id",
    [subjectId, educatorId],
  );
  if (rows.length === 0) throw new AdminError("not_found", "That assignment was not found.");
}

export type AuditEntry = {
  id: number;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
};

export async function listAuditLog(
  sql: Sql,
  filter: { entityType?: string | null; page?: number } = {},
): Promise<{ entries: AuditEntry[]; total: number; entityTypes: string[] }> {
  const params: unknown[] = [];
  let where = "";
  if (filter.entityType) {
    params.push(filter.entityType);
    where = "where a.entity_type = $1";
  }
  const page = Math.max(1, filter.page ?? 1);
  const [count] = await sql.query<{ n: number }>(`select count(*)::int as n from public.audit_logs a ${where}`, params);
  const rows = await sql.query<{
    id: string; actor_name: string | null; action: string; entity_type: string; entity_id: string | null;
    details: Record<string, unknown>; created_at: string;
  }>(
    `select a.id::text, coalesce(nullif(p.full_name, ''), p.email) as actor_name, a.action, a.entity_type, a.entity_id,
            a.details, a.created_at::text
     from public.audit_logs a left join public.profiles p on p.id = a.actor_id
     ${where} order by a.created_at desc, a.id desc limit ${AUDIT_PER_PAGE} offset ${(page - 1) * AUDIT_PER_PAGE}`,
    params,
  );
  const types = await sql.query<{ entity_type: string }>("select distinct entity_type from public.audit_logs order by 1");
  return {
    total: count?.n ?? 0,
    entityTypes: types.map((t) => t.entity_type),
    entries: rows.map((r) => ({
      id: Number(r.id),
      actorName: r.actor_name,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      details: r.details ?? {},
      createdAt: r.created_at,
    })),
  };
}

export type AdminOverview = {
  people: Record<Role, number>;
  inactive: number;
  content: { kind: string; label: string; href: string; published: number; drafts: number }[];
  recentAudit: AuditEntry[];
};

const CONTENT_TABLES: { table: string; label: string; href: string; where?: string }[] = [
  { table: "subjects", label: "Subjects", href: "/admin/subjects" },
  { table: "lessons", label: "Lessons", href: "/admin/subjects" },
  { table: "questions", label: "Exam questions", href: "/admin/questions" },
  { table: "clinical_skills", label: "Clinical skills", href: "/admin/skills" },
  { table: "medical_references", label: "Reference tables", href: "/admin/references" },
  { table: "flashcard_decks", label: "Platform flashcard decks", href: "/admin/decks", where: "owner_id is null" },
  { table: "announcements", label: "Announcements", href: "/admin/announcements" },
];

export async function loadAdminOverview(sql: Sql): Promise<AdminOverview> {
  const roleRows = await sql.query<{ role: Role; n: number }>(
    "select role, count(*)::int as n from public.profiles where is_active group by role",
  );
  const [inactive] = await sql.query<{ n: number }>("select count(*)::int as n from public.profiles where not is_active");
  const content: AdminOverview["content"] = [];
  for (const t of CONTENT_TABLES) {
    const [row] = await sql.query<{ published: number; drafts: number }>(
      `select count(*) filter (where status = 'published')::int as published,
              count(*) filter (where status in ('draft', 'review'))::int as drafts
       from public.${t.table} ${t.where ? `where ${t.where}` : ""}`,
    );
    content.push({ kind: t.table, label: t.label, href: t.href, published: row?.published ?? 0, drafts: row?.drafts ?? 0 });
  }
  const { entries } = await listAuditLog(sql, { page: 1 });
  return {
    people: {
      student: roleRows.find((r) => r.role === "student")?.n ?? 0,
      educator: roleRows.find((r) => r.role === "educator")?.n ?? 0,
      admin: roleRows.find((r) => r.role === "admin")?.n ?? 0,
    },
    inactive: inactive?.n ?? 0,
    content,
    recentAudit: entries.slice(0, 8),
  };
}


/** Every subject, for choosing which ones an educator looks after. */
export async function listSubjectOptions(sql: Sql): Promise<SubjectOption[]> {
  return sql.query<SubjectOption>("select id::text as id, title from public.subjects order by title");
}
