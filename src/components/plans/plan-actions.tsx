"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { endDemoPlanAction, startCheckoutAction, startDemoPlanAction } from "@/server/actions/billing";

export function DemoPlanButton({ plan, label }: { plan: "pro" | "institution"; label: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <Button
      variant="accent"
      loading={pending}
      onClick={() =>
        start(async () => {
          const res = await startDemoPlanAction(plan);
          if (res.ok) {
            toast.show(res.message ?? "Demo plan started.", "success");
            router.refresh();
          } else toast.show(res.error, "error");
        })
      }
    >
      {label}
    </Button>
  );
}

export function EndDemoPlanButton() {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        End demo plan
      </Button>
      <ConfirmDialog
        open={open}
        busy={pending}
        title="End the demo plan?"
        description="You'll go back to the free plan. Your notes, progress and results stay as they are."
        confirmLabel="End demo plan"
        tone="primary"
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            const res = await endDemoPlanAction();
            setOpen(false);
            if (res.ok) {
              toast.show(res.message ?? "Demo plan ended.", "success");
              router.refresh();
            } else toast.show(res.error, "error");
          })
        }
      />
    </>
  );
}

export function CheckoutButton({ plan, label, providerLabel }: { plan: "pro"; label: string; providerLabel: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <Button
        variant="accent"
        loading={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await startCheckoutAction(plan);
            if (res.ok && res.data) window.location.assign(res.data.redirectUrl);
            else if (!res.ok) setError(res.error);
          })
        }
      >
        {label}
      </Button>
      <p className="text-xs text-slate-500">You&apos;ll pay on {providerLabel}&apos;s secure page. NurseAcademy never sees your card or mobile money details.</p>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
