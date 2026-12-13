"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import type { ContentStatus } from "@/lib/validation/studio";
import { deleteSubjectAction, setSubjectStatusAction } from "@/server/actions/studio";
import { StatusControl } from "./status-control";

export function SubjectStatus({ subjectId, status, role }: { subjectId: string; status: ContentStatus; role: "educator" | "admin" }) {
  return (
    <StatusControl
      id={subjectId}
      label="Subject status"
      status={status}
      role={role}
      thing="subject"
      action={(next) => setSubjectStatusAction({ subjectId, status: next })}
    />
  );
}

export function SubjectDangerZone({ subjectId, title, empty }: { subjectId: string; title: string; empty: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();
  if (!empty) {
    return <p className="text-sm text-slate-600">Subjects with lessons can&apos;t be deleted, so students&apos; progress is kept. Archive it instead.</p>;
  }
  return (
    <>
      <p className="mb-3 text-sm text-slate-600">This subject has no lessons, so it can be deleted.</p>
      <Button variant="danger" onClick={() => setOpen(true)}>Delete subject</Button>
      <ConfirmDialog
        open={open}
        busy={busy}
        title={`Delete ${title}?`}
        description="The subject and its empty modules are removed for good. This can't be undone."
        confirmLabel="Delete subject"
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            const res = await deleteSubjectAction({ subjectId });
            setOpen(false);
            if (res.ok) {
              show(res.message ?? "Deleted.", "success");
              router.push("/studio");
            } else show(res.error, "error");
          })
        }
      />
    </>
  );
}
