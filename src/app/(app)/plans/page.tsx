import { Check, CreditCard, Minus } from "lucide-react";
import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { CheckoutButton, DemoPlanButton, EndDemoPlanButton } from "@/components/plans/plan-actions";
import { ENTITLEMENT_FLAGS, ENTITLEMENT_LABELS, PLAN_SUMMARIES, formatMoney, type PlanInfo } from "@/lib/plans";
import { formatDate } from "@/lib/format";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { isDemoMode } from "@/server/env";
import { manualPaymentInstructions, paymentProvider } from "@/server/payments/config";
import { billingSummary, isFreeForEveryone, loadPlans } from "@/server/services/billing";

export const metadata: Metadata = { title: "Plans" };

const STATUS_LABEL: Record<string, string> = { active: "Paid", trialing: "Trial", demo: "Demo" };
const PAYMENT_LABEL: Record<string, { text: string; tone: "green" | "amber" | "red" | "slate" }> = {
  verified: { text: "Paid", tone: "green" },
  pending: { text: "Not finished", tone: "amber" },
  failed: { text: "Not paid", tone: "red" },
  refunded: { text: "Refunded", tone: "slate" },
};

function price(plan: PlanInfo): string {
  if (plan.plan === "free") return "Free";
  if (plan.priceMinor <= 0) return "Price not set yet";
  return `${formatMoney(plan.priceMinor, plan.currency)} for ${plan.periodDays} days`;
}

export default async function PlansPage() {
  const user = await requireUser();
  const demo = isDemoMode();
  const provider = paymentProvider();
  const [plans, summary, free] = await asCurrentUser(
    async (sql) => [await loadPlans(sql), await billingSummary(sql, user.id), await isFreeForEveryone(sql)] as const,
  );
  if (free) return <FreeForEveryoneNotice />;
  const demoSub = summary.subscriptions.find((s) => s.status === "demo");
  const manualNote = demo || provider ? null : manualPaymentInstructions();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans"
        description={
          demo
            ? "Demo mode: you can try a paid plan with the sample data. Nothing is paid and no payment details are asked for."
            : "Compare what each plan includes. Paid access starts only after the payment provider confirms your payment."
        }
      />

      <Card>
        <CardBody className="flex flex-wrap items-center gap-3">
          <CreditCard className="size-5 text-teal-700" aria-hidden />
          <p className="text-sm text-slate-700">
            Your plan: <span className="font-semibold text-navy-900">{plans.find((p) => p.plan === summary.currentPlan)?.name ?? "Free"}</span>
          </p>
          {summary.subscriptions.map((s) => (
            <Badge key={s.id} tone={s.status === "demo" ? "amber" : "teal"}>
              {STATUS_LABEL[s.status] ?? s.status} {plans.find((p) => p.plan === s.plan)?.name}
              {s.endsAt ? ` until ${formatDate(s.endsAt)}` : ""}
            </Badge>
          ))}
          {demo && demoSub ? (
            <div className="ml-auto">
              <EndDemoPlanButton />
            </div>
          ) : null}
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((plan) => {
          const current = plan.plan === summary.currentPlan;
          return (
            <Card key={plan.plan} className={current ? "ring-2 ring-teal-500" : undefined}>
              <CardHeader title={plan.name} action={current ? <Badge tone="teal">Your plan</Badge> : undefined} />
              <CardBody className="space-y-4">
                <p className="text-2xl font-semibold text-navy-900">{price(plan)}</p>
                <p className="text-sm text-slate-600">{PLAN_SUMMARIES[plan.plan]}</p>
                <ul className="space-y-2 text-sm">
                  {ENTITLEMENT_FLAGS.map((key) => (
                    <li key={key} className="flex gap-2">
                      {plan.entitlements[key] ? (
                        <Check className="mt-0.5 size-4 shrink-0 text-green-700" aria-label="Included" />
                      ) : (
                        <Minus className="mt-0.5 size-4 shrink-0 text-slate-400" aria-label="Not included" />
                      )}
                      <span className={plan.entitlements[key] ? "text-slate-800" : "text-slate-500"}>{ENTITLEMENT_LABELS[key]}</span>
                    </li>
                  ))}
                  <li className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-green-700" aria-hidden />
                    <span className="text-slate-800">
                      {plan.entitlements.ai_tutor_daily} {ENTITLEMENT_LABELS.ai_tutor_daily}
                    </span>
                  </li>
                </ul>
                <PlanAction plan={plan} current={current} demo={demo} providerLabel={provider?.label ?? null} manualNote={manualNote} />
              </CardBody>
            </Card>
          );
        })}
      </div>

      {summary.payments.length > 0 ? (
        <Card>
          <CardHeader title="Your payments" />
          <CardBody>
            <ul className="divide-y divide-slate-100 text-sm">
              {summary.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="text-slate-700">{formatDate(p.createdAt)}</span>
                  <span className="font-medium text-navy-900">{plans.find((x) => x.plan === p.plan)?.name}</span>
                  <span className="text-slate-700">{formatMoney(p.amountMinor, p.currency)}</span>
                  <Badge tone={PAYMENT_LABEL[p.status]?.tone ?? "slate"}>{PAYMENT_LABEL[p.status]?.text ?? p.status}</Badge>
                  <span className="ml-auto font-mono text-xs text-slate-500">{p.reference}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

function FreeForEveryoneNotice() {
  return (
    <div className="space-y-6">
      <PageHeader title="Plans" description="Everything in NurseAcademy is free right now." />
      <Card>
        <CardBody className="space-y-2 text-sm text-slate-700">
          <p className="flex items-center gap-2 font-medium text-navy-900">
            <Check className="size-5 text-green-700" aria-hidden /> Every lesson, skill guide, reference table, flashcard collection and practice exam is open to you.
          </p>
          <p>There is nothing to buy and no payment is asked for. If that changes, this page will say so first.</p>
        </CardBody>
      </Card>
    </div>
  );
}

function PlanAction({
  plan,
  current,
  demo,
  providerLabel,
  manualNote,
}: {
  plan: PlanInfo;
  current: boolean;
  demo: boolean;
  providerLabel: string | null;
  manualNote: string | null;
}) {
  if (plan.plan === "free") return null;
  if (demo) {
    if (current) return <p className="text-sm text-slate-600">You&apos;re trying this plan in demo mode.</p>;
    return <DemoPlanButton plan={plan.plan} label={`Try ${plan.name} (demo)`} />;
  }
  if (plan.plan === "institution") {
    return <p className="text-sm text-slate-600">Institution plans are arranged directly with the NurseAcademy team, not bought here.</p>;
  }
  if (!providerLabel) {
    if (manualNote) {
      return (
        <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          <p className="font-medium text-navy-900">{current ? "How to add more time" : `How to get ${plan.name}`}</p>
          <p className="whitespace-pre-line">{manualNote}</p>
          <p className="text-xs text-slate-500">An administrator turns the plan on after checking your payment.</p>
        </div>
      );
    }
    return <p className="text-sm text-slate-600">Payments are not set up on this site yet, so this plan can&apos;t be bought at the moment.</p>;
  }
  if (plan.priceMinor <= 0) return <p className="text-sm text-slate-600">An administrator hasn&apos;t set a price for this plan yet.</p>;
  return <CheckoutButton plan="pro" label={current ? `Add ${plan.periodDays} more days` : `Get ${plan.name}`} providerLabel={providerLabel} />;
}
