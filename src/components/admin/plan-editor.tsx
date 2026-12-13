"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { ENTITLEMENT_FLAGS, ENTITLEMENT_LABELS, type PlanInfo } from "@/lib/plans";
import { updatePlanAction } from "@/server/actions/billing";

/** Edits one plan's name, price, period and what it includes. */
export function PlanEditor({ plan }: { plan: PlanInfo }) {
  const [name, setName] = useState(plan.name);
  const [price, setPrice] = useState((plan.priceMinor / 100).toFixed(2));
  const [periodDays, setPeriodDays] = useState(String(plan.periodDays));
  const [ent, setEnt] = useState(plan.entitlements);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();
  const p = plan.plan;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setErrors({});
          setFormError("");
          const res = await updatePlanAction({ plan: p, name, price: p === "free" ? "0" : price, periodDays, entitlements: ent });
          if (res.ok) {
            show(res.message ?? "Plan saved.", "success");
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
        <Field label="Name" htmlFor={`${p}-name`} error={errors.name}>
          <Input id={`${p}-name`} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        </Field>
        <Field label={`Price (${plan.currency})`} htmlFor={`${p}-price`} error={errors.price} hint={p === "free" ? "The free plan always costs nothing." : "0 means not for sale yet."}>
          <Input id={`${p}-price`} inputMode="decimal" value={p === "free" ? "0.00" : price} disabled={p === "free"} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field label="Days per payment" htmlFor={`${p}-days`} error={errors.periodDays}>
          <Input id={`${p}-days`} type="number" min={1} max={366} value={periodDays} onChange={(e) => setPeriodDays(e.target.value)} />
        </Field>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-navy-900">Included</legend>
        {ENTITLEMENT_FLAGS.map((key) => (
          <label key={key} className="flex items-start gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-teal-600"
              checked={ent[key]}
              onChange={(e) => setEnt({ ...ent, [key]: e.target.checked })}
            />
            {ENTITLEMENT_LABELS[key]}
          </label>
        ))}
        <Field label={ENTITLEMENT_LABELS.ai_tutor_daily} htmlFor={`${p}-tutor`} error={errors.entitlements} className="max-w-xs">
          <Input
            id={`${p}-tutor`}
            type="number"
            min={0}
            max={1000}
            value={ent.ai_tutor_daily}
            onChange={(e) => setEnt({ ...ent, ai_tutor_daily: Number(e.target.value) })}
          />
        </Field>
      </fieldset>
      <Button type="submit" loading={pending}>
        Save {plan.name}
      </Button>
    </form>
  );
}
