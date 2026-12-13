"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import type { ContentStatus } from "@/lib/validation/studio";
import { deleteQuestionAction, setQuestionStatusAction } from "@/server/actions/studio";
import { StatusControl } from "./status-control";

export function QuestionStatus({ questionId, status, role }: { questionId: string; status: ContentStatus; role: "educator" | "admin" }) {
  return (
    <StatusControl id={questionId} label="Question status" status={status} role={role} thing="question" action={(next) => setQuestionStatusAction({ questionId, status: next })} />
  );
}

export function QuestionDangerZone({ questionId, used }: { questionId: string; used: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();
  if (used) return <p className="text-sm text-slate-600">Students have answered this question, so it can&apos;t be deleted. Archive it instead.</p>;
  return (
    <>
      <p className="mb-3 text-sm text-slate-600">No student has answered it yet, so it can be deleted.</p>
      <Button variant="danger" onClick={() => setOpen(true)}>Delete question</Button>
      <ConfirmDialog
        open={open}
        busy={busy}
        title="Delete this question?"
        description="The question and its answer key are removed for good. This can't be undone."
        confirmLabel="Delete question"
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            const res = await deleteQuestionAction({ questionId });
            setOpen(false);
            if (res.ok) {
              show(res.message ?? "Deleted.", "success");
              router.push("/studio/questions");
            } else show(res.error, "error");
          })
        }
      />
    </>
  );
}
