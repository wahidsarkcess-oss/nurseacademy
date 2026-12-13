"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { endGrantedPlanAction, grantPlanAction } from "@/server/actions/billing";

export type ManualGrantView = { id: string; email: string | null; planName: string; endsAt: string; grantedAt: string; note: string | null };

/** Gives a plan to an account by hand, after the person paid another way. */
export function ManualGrantForm({ proName, institutionName, proDays }: { proName: string; institutionName: string; proDays: number }) {
  const [email, setEmail] = useState("");
  const [plan, setPlan] = useState<"pro" | "institution">("pro");
  const [days, setDays] = useState(String(proDays));
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setErrors({});
          setFormError("");
          const res = await grantPlanAction({ email, plan, days, note });
          if (res.ok) {
            show(res.message ?? "Plan given.", "success");
            setEmail("");
            setNote("");
            router.refresh();
          } else {
            setFormError(res.error);
            setErrors(res.fieldErrors ?? {});
          }
        });
      }}
    >
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Account email" htmlFor="grant-email" error={errors.email} className="sm:col-span-2">
          <Input id="grant-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!errors.email} required />
        </Field>
        <Field label="Plan" htmlFor="grant-plan" error={errors.plan}>
          <Select id="grant-plan" value={plan} onChange={(e) => setPlan(e.target.value === "institution" ? "institution" : "pro")}>
            <option value="pro">{proName}</option>
            <option value="institution">{institutionName}</option>
          </Select>
        </Field>
        <Field label="Days" htmlFor="grant-days" error={errors.days} hint="Added to any time they already have on this plan.">
          <Input id="grant-days" type="number" min={1} max={366} value={days} onChange={(e) => setDays(e.target.value)} invalid={!!errors.days} required />
        </Field>
        <Field label="Note" htmlFor="grant-note" error={errors.note} hint="For example the mobile money reference and amount. Saved in the audit log." className="sm:col-span-2">
          <Input id="grant-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} invalid={!!errors.note} required />
        </Field>
      </div>
      <p className="text-xs text-slate-500">Only give a plan after you have checked that the payment arrived. Nothing is charged here.</p>
      <Button type="submit" loading={pending}>
        Give plan
      </Button>
    </form>
  );
}

/** Plans given by hand that are still running, each with a way to end it. */
export function ManualGrantList({ grants }: { grants: ManualGrantView[] }) {
  const [ending, setEnding] = useState<ManualGrantView | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();

  if (grants.length === 0) return <EmptyState title="No plans given by hand" description="Plans you give here appear in this list until they end." />;

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="py-2 pr-4">Account</th>
              <th className="py-2 pr-4">Plan</th>
              <th className="py-2 pr-4">Ends</th>
              <th className="py-2 pr-4">Note</th>
              <th className="py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {grants.map((g) => (
              <tr key={g.id}>
                <td className="py-2 pr-4">{g.email ?? "Deleted account"}</td>
                <td className="py-2 pr-4">
                  <Badge tone="green">{g.planName}</Badge>
                </td>
                <td className="py-2 pr-4 whitespace-nowrap">{formatDate(g.endsAt)}</td>
                <td className="py-2 pr-4 text-slate-600">{g.note ?? ""}</td>
                <td className="py-2 text-right">
                  <Button variant="ghost" size="sm" onClick={() => setEnding(g)}>
                    End plan
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ConfirmDialog
        open={ending !== null}
        title="End this plan now?"
        description={ending ? `${ending.email ?? "This account"} loses this plan straight away. Any plan they paid for online stays. This is recorded in the audit log.` : undefined}
        confirmLabel="End plan"
        tone="danger"
        busy={pending}
        onCancel={() => setEnding(null)}
        onConfirm={() => {
          if (!ending) return;
          const id = ending.id;
          start(async () => {
            const res = await endGrantedPlanAction({ id });
            setEnding(null);
            if (res.ok) {
              show(res.message ?? "Plan ended.", "success");
              router.refresh();
            } else {
              show(res.error, "error");
            }
          });
        }}
      />
    </>
  );
}
