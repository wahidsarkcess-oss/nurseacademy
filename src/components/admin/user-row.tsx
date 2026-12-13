"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { assignEducatorAction, setUserActiveAction, setUserRoleAction, unassignEducatorAction } from "@/server/actions/admin";
import { ROLE_LABELS, ROLES, type AdminUser, type Role, type SubjectOption } from "@/lib/admin";

type Pending =
  | { kind: "role"; role: Role }
  | { kind: "active"; active: boolean }
  | null;

function dateLabel(iso: string | null): string {
  if (!iso) return "Never";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra" });
}

export function UserRow({ user, isSelf, subjects }: { user: AdminUser; isSelf: boolean; subjects: SubjectOption[] }) {
  const router = useRouter();
  const { show } = useToast();
  const [busy, startTransition] = useTransition();
  const [pending, setPending] = useState<Pending>(null);
  const [roleChoice, setRoleChoice] = useState<Role>(user.role);
  const [subjectChoice, setSubjectChoice] = useState("");

  function run(action: () => Promise<ActionResult>, after?: () => void) {
    startTransition(async () => {
      const res = await action();
      if (res.ok) {
        show(res.message ?? "Saved.", "success");
        after?.();
        router.refresh();
      } else {
        show(res.error, "error");
      }
      setPending(null);
    });
  }

  const assigned = new Set(user.subjects.map((s) => s.id));
  const available = subjects.filter((s) => !assigned.has(s.id));
  const nameId = `user-${user.id}-name`;

  return (
    <Card aria-labelledby={nameId}>
      <CardBody className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p id={nameId} className="font-semibold text-navy-900">
              {user.fullName || "No name yet"}
              {isSelf ? <span className="ml-2 text-sm font-normal text-slate-500">(you)</span> : null}
            </p>
            <p className="truncate text-sm text-slate-600">{user.email}</p>
            <p className="mt-1 text-xs text-slate-500">
              Joined {dateLabel(user.createdAt)} · Last active {dateLabel(user.lastActiveAt)} · Plan {user.plan}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={user.role === "admin" ? "navy" : user.role === "educator" ? "teal" : "slate"}>{ROLE_LABELS[user.role]}</Badge>
            {user.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}
            {user.isDemo ? <Badge tone="amber">Demo account</Badge> : null}
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor={`role-${user.id}`} className="mb-1 block text-sm font-medium text-slate-700">Role</label>
            <div className="flex gap-2">
              <Select
                id={`role-${user.id}`}
                value={roleChoice}
                disabled={busy || isSelf}
                onChange={(e) => setRoleChoice(e.target.value as Role)}
                className="w-40"
              >
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </Select>
              <Button
                variant="secondary"
                disabled={busy || isSelf || roleChoice === user.role}
                onClick={() => setPending({ kind: "role", role: roleChoice })}
              >
                Change role
              </Button>
            </div>
          </div>
          <Button
            variant={user.isActive ? "danger" : "secondary"}
            disabled={busy || isSelf}
            onClick={() => setPending({ kind: "active", active: !user.isActive })}
          >
            {user.isActive ? "Deactivate" : "Reactivate"}
          </Button>
          {isSelf ? <p className="text-xs text-slate-500">You can&rsquo;t change your own role or status.</p> : null}
        </div>

        {user.role === "educator" ? (
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="mb-2 text-sm font-medium text-slate-700">Subjects they look after</p>
            {user.subjects.length ? (
              <ul className="mb-3 flex flex-wrap gap-2">
                {user.subjects.map((s) => (
                  <li key={s.id} className="flex items-center gap-1 rounded-full bg-white px-3 py-1 text-sm ring-1 ring-slate-200">
                    {s.title}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => unassignEducatorAction({ educatorId: user.id, subjectId: s.id }))}
                      className="rounded-full p-0.5 text-slate-500 hover:bg-slate-100 hover:text-red-700 disabled:opacity-50"
                      aria-label={`Remove ${s.title} from ${user.fullName || user.email}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-3 text-sm text-slate-500">None yet. Educators can only edit and see students in subjects assigned here.</p>
            )}
            {available.length ? (
              <div className="flex flex-wrap gap-2">
                <label htmlFor={`subject-${user.id}`} className="sr-only">Subject to assign</label>
                <Select id={`subject-${user.id}`} value={subjectChoice} disabled={busy} onChange={(e) => setSubjectChoice(e.target.value)} className="w-64">
                  <option value="">Choose a subject</option>
                  {available.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </Select>
                <Button
                  variant="secondary"
                  disabled={busy || !subjectChoice}
                  onClick={() => run(() => assignEducatorAction({ educatorId: user.id, subjectId: subjectChoice }), () => setSubjectChoice(""))}
                >
                  Assign
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardBody>

      <ConfirmDialog
        open={pending !== null}
        busy={busy}
        title={
          pending?.kind === "role"
            ? `Make ${user.fullName || user.email} ${ROLE_LABELS[pending.role].toLowerCase() === "administrator" ? "an administrator" : `a ${ROLE_LABELS[pending.role].toLowerCase()}`}?`
            : pending?.kind === "active" && !pending.active
              ? `Deactivate ${user.fullName || user.email}?`
              : `Reactivate ${user.fullName || user.email}?`
        }
        description={
          pending?.kind === "role"
            ? pending.role === "admin"
              ? "Administrators can change anyone's role, publish content and read the audit log."
              : user.role === "educator"
                ? "They will lose access to the subjects they look after. The change is written to the audit log."
                : "The change is written to the audit log."
            : pending?.kind === "active" && !pending.active
              ? "They lose access on their next page load and can't use the app until reactivated. Their work is kept."
              : "They will be able to sign in again."
        }
        confirmLabel={pending?.kind === "role" ? "Change role" : pending?.kind === "active" && !pending.active ? "Deactivate" : "Reactivate"}
        tone={pending?.kind === "active" && !pending.active ? "danger" : "primary"}
        onCancel={() => {
          setPending(null);
          setRoleChoice(user.role);
        }}
        onConfirm={() => {
          if (pending?.kind === "role") run(() => setUserRoleAction({ userId: user.id, role: pending.role }));
          else if (pending?.kind === "active") run(() => setUserActiveAction({ userId: user.id, active: pending.active }));
        }}
      />
    </Card>
  );
}
