"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { setFreeForEveryoneAction } from "@/server/actions/billing";

/** Administrators switch free for everyone on or off here. Each change is audited. */
export function FreeForEveryoneSwitch({ on }: { on: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Badge tone={on ? "green" : "slate"}>{on ? "On: everything is free" : "Off: plans apply"}</Badge>
      <Button variant={on ? "secondary" : "accent"} onClick={() => setOpen(true)}>
        {on ? "Turn off free for everyone" : "Make everything free"}
      </Button>
      <ConfirmDialog
        open={open}
        busy={pending}
        title={on ? "Turn off free for everyone?" : "Make everything free for everyone?"}
        description={
          on
            ? "People go back to their own plans. Anyone without a paid plan, or a plan given by hand, loses Student Pro content straight away."
            : "Every signed-in account gets Student Pro access, the Plans page says everything is free, and nothing can be bought. Each person's AI tutor allowance becomes the Student Pro allowance; the app-wide AI_DAILY_LIMIT still applies."
        }
        confirmLabel={on ? "Turn it off" : "Make everything free"}
        tone="primary"
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            const res = await setFreeForEveryoneAction(!on);
            setOpen(false);
            if (res.ok) {
              toast.show(res.message ?? "Saved.", "success");
              router.refresh();
            } else toast.show(res.error, "error");
          })
        }
      />
    </div>
  );
}
