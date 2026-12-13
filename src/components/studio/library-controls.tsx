"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import type { ContentStatus } from "@/lib/validation/studio";
import {
  deleteCollectionAction,
  deleteReferenceAction,
  deleteSkillAction,
  setCollectionStatusAction,
  setReferenceStatusAction,
  setSkillStatusAction,
} from "@/server/actions/library";
import { StatusControl } from "./status-control";

type Kind = "skill" | "reference" | "collection";

const NAMES: Record<Kind, { thing: string; label: string; back: string }> = {
  skill: { thing: "skill", label: "Skill status", back: "/studio/skills" },
  reference: { thing: "table", label: "Table status", back: "/studio/references" },
  collection: { thing: "collection", label: "Collection status", back: "/studio/decks" },
};

function setStatus(kind: Kind, id: string, status: ContentStatus) {
  if (kind === "skill") return setSkillStatusAction({ skillId: id, status });
  if (kind === "reference") return setReferenceStatusAction({ referenceId: id, status });
  return setCollectionStatusAction({ collectionId: id, status });
}

function remove(kind: Kind, id: string) {
  if (kind === "skill") return deleteSkillAction({ skillId: id });
  if (kind === "reference") return deleteReferenceAction({ referenceId: id });
  return deleteCollectionAction({ collectionId: id });
}

export function LibraryStatus({ kind, id, status, role }: { kind: Kind; id: string; status: ContentStatus; role: "educator" | "admin" }) {
  const n = NAMES[kind];
  return <StatusControl id={id} label={n.label} status={status} role={role} thing={n.thing} action={(next) => setStatus(kind, id, next)} />;
}

/**
 * Delete with a confirmation. When students have used the item, deleting is
 * not offered; the database refuses it too and suggests archiving.
 */
export function LibraryDangerZone({ kind, id, usedNote, canDelete }: { kind: Kind; id: string; usedNote: string | null; canDelete: boolean }) {
  const n = NAMES[kind];
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();
  if (usedNote) return <p className="text-sm text-slate-600">{usedNote}</p>;
  if (!canDelete) return <p className="text-sm text-slate-600">Only an administrator can delete this {n.thing}.</p>;
  return (
    <>
      <p className="mb-3 text-sm text-slate-600">No student has used it yet, so it can be deleted.</p>
      <Button variant="danger" onClick={() => setOpen(true)}>Delete {n.thing}</Button>
      <ConfirmDialog
        open={open}
        busy={busy}
        title={`Delete this ${n.thing}?`}
        description="It is removed for good. This can't be undone."
        confirmLabel={`Delete ${n.thing}`}
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            const res = await remove(kind, id);
            setOpen(false);
            if (res.ok) {
              show(res.message ?? "Deleted.", "success");
              router.push(n.back as "/");
            } else show(res.error, "error");
          })
        }
      />
    </>
  );
}
