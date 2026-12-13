"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { setSkillNoteAction } from "@/server/actions/teaching";

/** An educator's note on one student's practice of one skill. */
export function SkillNote({ studentId, skillId, skillTitle, note }: { studentId: string; skillId: string; skillTitle: string; note: string }) {
  const [value, setValue] = useState(note);
  const [busy, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();
  const id = `note-${skillId}`;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium text-slate-700">Your note on {skillTitle}</label>
      <Textarea id={id} rows={2} maxLength={2000} value={value} onChange={(e) => setValue(e.target.value)} placeholder="What went well, and what to practise next" />
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        disabled={busy || value.trim() === note.trim()}
        onClick={() =>
          start(async () => {
            const res = await setSkillNoteAction({ studentId, skillId, note: value });
            if (res.ok) {
              show(res.message ?? "Saved.", "success");
              router.refresh();
            } else show(res.error, "error");
          })
        }
      >
        Save note
      </Button>
    </div>
  );
}
