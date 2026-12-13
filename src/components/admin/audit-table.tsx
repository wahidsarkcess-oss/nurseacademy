import type { AuditEntry } from "@/server/services/admin";

const ACTIONS: Record<string, string> = {
  insert: "Created",
  update: "Changed",
  delete: "Deleted",
  set_role: "Changed role",
  activate_user: "Reactivated account",
  deactivate_user: "Deactivated account",
};

const ENTITIES: Record<string, string> = {
  profiles: "Person",
  subjects: "Subject",
  modules: "Module",
  lessons: "Lesson",
  lesson_bodies: "Lesson text",
  questions: "Question",
  question_keys: "Answer key",
  examinations: "Exam",
  clinical_skills: "Skill",
  skill_checklists: "Skill checklist",
  medical_references: "Reference table",
  announcements: "Announcement",
  plan_entitlements: "Plan",
  app_settings: "Setting",
  subject_educators: "Educator assignment",
  programmes: "Programme",
  flashcard_decks: "Flashcard deck",
};

export function entityLabel(type: string): string {
  return ENTITIES[type] ?? type;
}

function describe(e: AuditEntry): string {
  const d = e.details as { title?: string; status?: string; previous_status?: string; role?: string };
  const parts: string[] = [];
  if (d.title) parts.push(`“${d.title}”`);
  if (d.role) parts.push(`to ${d.role}`);
  if (d.previous_status && d.status && d.previous_status !== d.status) parts.push(`${d.previous_status} → ${d.status}`);
  else if (d.status && e.action === "insert") parts.push(`as ${d.status}`);
  return parts.join(" ");
}

export function AuditTable({ entries }: { entries: AuditEntry[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr className="text-left text-slate-500">
            <th className="py-1 pr-3 font-medium">When</th>
            <th className="py-1 pr-3 font-medium">Who</th>
            <th className="py-1 pr-3 font-medium">What</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {entries.map((e) => (
            <tr key={e.id} className="align-top">
              <td className="whitespace-nowrap py-2 pr-3 text-slate-500">
                {new Date(e.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Accra" })}
              </td>
              <td className="py-2 pr-3">{e.actorName ?? "System"}</td>
              <td className="py-2 pr-3">
                <span className="font-medium text-slate-800">{ACTIONS[e.action] ?? e.action}</span>{" "}
                <span className="text-slate-600">{entityLabel(e.entityType).toLowerCase()}</span>{" "}
                <span className="text-slate-500">{describe(e)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
