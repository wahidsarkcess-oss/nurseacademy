"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { allowedStatuses, STATUS_LABELS, type ContentStatus } from "@/lib/validation/studio";

const HINTS: Record<ContentStatus, string> = {
  draft: "Only staff can see it.",
  review: "Ready for an administrator to check and publish.",
  published: "Students can see it (if the subject and module are published too).",
  archived: "Hidden from students. Their past progress and results are kept.",
};

/**
 * Moves content between draft, review, published and archived. Educators are
 * offered draft and review only; the database refuses anything else from them.
 */
export function StatusControl({
  id,
  label,
  status,
  role,
  action,
  thing,
}: {
  id: string;
  label: string;
  status: ContentStatus;
  role: "educator" | "admin";
  action: (next: ContentStatus) => Promise<ActionResult<unknown>>;
  thing: string;
}) {
  const router = useRouter();
  const { show } = useToast();
  const [choice, setChoice] = useState<ContentStatus>(status);
  const [confirming, setConfirming] = useState(false);
  const [busy, start] = useTransition();
  const options = allowedStatuses(role);
  const canLeaveCurrent = options.includes(status) || role === "admin";

  function apply() {
    start(async () => {
      const res = await action(choice);
      setConfirming(false);
      if (res.ok) {
        show(res.message ?? "Status updated.", "success");
        router.refresh();
      } else {
        show(res.error, "error");
        setChoice(status);
      }
    });
  }

  if (!canLeaveCurrent) {
    return <p className="text-sm text-slate-600">{STATUS_LABELS[status]}. Only an administrator can change this.</p>;
  }

  return (
    <div>
      <label htmlFor={`status-${id}`} className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      <div className="flex flex-wrap items-center gap-2">
        <Select id={`status-${id}`} value={choice} disabled={busy} onChange={(e) => setChoice(e.target.value as ContentStatus)} className="w-40">
          {(options.includes(status) ? options : [status, ...options]).map((s) => (
            <option key={s} value={s} disabled={!options.includes(s)}>{STATUS_LABELS[s]}</option>
          ))}
        </Select>
        <Button
          variant="secondary"
          disabled={busy || choice === status}
          loading={busy}
          onClick={() => (choice === "archived" || choice === "published" || status === "published" ? setConfirming(true) : apply())}
        >
          Change status
        </Button>
      </div>
      <p className="mt-1 text-xs text-slate-500">{HINTS[choice]}</p>
      <ConfirmDialog
        open={confirming}
        busy={busy}
        title={choice === "published" ? `Publish this ${thing}?` : choice === "archived" ? `Archive this ${thing}?` : `Take this ${thing} off the student site?`}
        description={
          choice === "published"
            ? "Students will be able to see it. The change is written to the audit log."
            : choice === "archived"
              ? "Students will no longer see it. Their progress and results are kept, and you can publish it again later."
              : `Students will no longer see it until it is published again. It will be set to ${STATUS_LABELS[choice].toLowerCase()}.`
        }
        confirmLabel={choice === "published" ? "Publish" : choice === "archived" ? "Archive" : "Change status"}
        tone={choice === "published" ? "primary" : "danger"}
        onCancel={() => {
          setConfirming(false);
          setChoice(status);
        }}
        onConfirm={apply}
      />
    </div>
  );
}
