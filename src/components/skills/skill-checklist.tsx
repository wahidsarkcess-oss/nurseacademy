"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { markCompetentAction, saveChecklistAction } from "@/server/actions/skills";
import type { ChecklistItem, CompetencyStatus } from "@/server/services/skills";
import { CompetencyBadge } from "./competency-badge";

export function SkillChecklist({
  skillId,
  items,
  initialChecked,
  initialStatus,
}: {
  skillId: string;
  items: ChecklistItem[];
  initialChecked: string[];
  initialStatus: CompetencyStatus | null;
}) {
  const [checked, setChecked] = useState<string[]>(initialChecked);
  const [status, setStatus] = useState<CompetencyStatus | null>(initialStatus);
  const [pending, start] = useTransition();
  const toast = useToast();
  const allDone = items.length > 0 && items.every((i) => checked.includes(i.id));

  function toggle(id: string) {
    const previous = checked;
    const next = checked.includes(id) ? checked.filter((c) => c !== id) : [...checked, id];
    setChecked(next);
    start(async () => {
      const result = await saveChecklistAction({ skillId, checkedItems: next });
      if (result.ok && result.data) {
        setChecked(result.data.checkedItems);
        setStatus(result.data.status);
      } else if (!result.ok) {
        setChecked(previous);
        toast.show(result.error, "error");
      }
    });
  }

  function markCompetent() {
    start(async () => {
      const result = await markCompetentAction(skillId);
      if (result.ok && result.data) {
        setStatus(result.data.status);
        toast.show(result.message ?? "Saved.", "success");
      } else if (!result.ok) toast.show(result.error, "error");
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CompetencyBadge status={status} />
        <span className="text-sm text-slate-600">
          {checked.length} of {items.length} ticked
        </span>
      </div>
      <ProgressBar value={items.length ? (checked.length / items.length) * 100 : 0} label="Checklist progress" />
      <ul className="space-y-2">
        {items.map((item) => {
          const id = `check-${item.id}`;
          return (
            <li key={item.id} className="flex items-start gap-3 rounded-xl border border-slate-200 px-3 py-2">
              <input
                id={id}
                type="checkbox"
                className="mt-1 size-4 accent-teal-600"
                checked={checked.includes(item.id)}
                onChange={() => toggle(item.id)}
                disabled={pending}
              />
              <label htmlFor={id} className="flex-1 text-sm text-slate-800">
                {item.text}
                {item.critical ? (
                  <span className="ml-2 inline-flex items-center gap-1 text-xs font-medium text-red-700">
                    <AlertTriangle className="size-3" aria-hidden />
                    Critical step
                  </span>
                ) : null}
              </label>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-slate-500">
        Tick an item when you can do it reliably in practice sessions. This is your own self-assessment for revision. It is not a
        formal competency sign-off, which only your assessor or supervisor can give.
      </p>
      {status === "self_assessed_competent" ? (
        <p className="flex items-center gap-2 text-sm font-medium text-green-800">
          <CheckCircle2 className="size-4" aria-hidden />
          You marked this skill as self-assessed competent.
        </p>
      ) : (
        <Button variant="secondary" onClick={markCompetent} disabled={!allDone} loading={pending}>
          Mark as self-assessed competent
        </Button>
      )}
      {!allDone && status !== "self_assessed_competent" ? (
        <p className="text-xs text-slate-500">Tick every item first to mark yourself as competent.</p>
      ) : null}
    </div>
  );
}
