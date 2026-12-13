"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { deleteConversationAction } from "@/server/actions/tutor";

export function DeleteConversationButton({ conversationId, title }: { conversationId: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [busy, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();
  return (
    <>
      <Button variant="ghost" size="sm" icon={<Trash2 className="size-4" />} onClick={() => setOpen(true)}>
        Delete chat
      </Button>
      <ConfirmDialog
        open={open}
        title="Delete this conversation?"
        description={`"${title}" and all its messages will be removed. This cannot be undone.`}
        confirmLabel="Delete"
        tone="danger"
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          startTransition(async () => {
            const result = await deleteConversationAction(conversationId);
            setOpen(false);
            if (!result.ok) {
              toast.show(result.error, "error");
              return;
            }
            toast.show("Conversation deleted.", "success");
            router.replace("/tutor");
          })
        }
      />
    </>
  );
}
