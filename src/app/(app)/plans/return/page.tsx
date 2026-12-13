import { CheckCircle2, Clock, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { LinkButton } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { requireUser } from "@/server/auth/current-user";
import { asSystem } from "@/server/db";
import { paymentProvider } from "@/server/payments/config";
import { PaymentError } from "@/server/payments/types";
import { rateLimit } from "@/server/security/rate-limit";
import { confirmPayment, findPayment, type ConfirmOutcome } from "@/server/services/billing";

export const metadata: Metadata = { title: "Payment" };
export const dynamic = "force-dynamic";

/**
 * Where the payment provider sends people back. The query string is only a
 * hint: the server asks the provider itself before anything changes.
 */
export default async function PaymentReturnPage({ searchParams }: PageProps<"/plans/return">) {
  const user = await requireUser();
  const params = await searchParams;
  const reference = typeof params.reference === "string" ? params.reference : typeof params.trxref === "string" ? params.trxref : "";
  const provider = paymentProvider();

  let outcome: ConfirmOutcome | "unknown" | "busy" = "unknown";
  if (provider && reference) {
    const record = await asSystem((sql) => findPayment(sql, provider.id, reference));
    if (record && record.user_id === user.id) {
      if (!(await rateLimit(`payment-return:${user.id}`, 30, 600))) outcome = "busy";
      else {
        try {
          outcome = await confirmPayment(asSystem, provider, reference);
        } catch (err) {
          if (!(err instanceof PaymentError)) throw err;
          outcome = { state: "pending", userId: user.id };
        }
      }
    }
  }

  const view =
    outcome === "unknown"
      ? { icon: <XCircle className="size-8 text-slate-400" />, title: "We couldn't find that payment", text: "This link doesn't match a payment started from your account. If money left your account, contact the NurseAcademy team with your payment reference." }
      : outcome === "busy"
        ? { icon: <Clock className="size-8 text-amber-600" />, title: "Please wait a moment", text: "This page was refreshed many times. Try again in a few minutes." }
        : outcome.state === "active"
          ? { icon: <CheckCircle2 className="size-8 text-green-700" />, title: "Payment confirmed", text: "Your plan is active now. Thank you." }
          : outcome.state === "pending"
            ? { icon: <Clock className="size-8 text-amber-600" />, title: "Waiting for the payment provider", text: "Your payment isn't confirmed yet. This can take a few minutes for mobile money. Refresh this page shortly; your plan starts as soon as the payment is confirmed." }
            : outcome.reason === "mismatch"
              ? { icon: <XCircle className="size-8 text-red-600" />, title: "Payment needs checking", text: "The amount paid didn't match the plan price, so the plan wasn't started. Contact the NurseAcademy team with your payment reference." }
              : { icon: <XCircle className="size-8 text-red-600" />, title: "The payment didn't go through", text: "No plan was started. You can try again from the Plans page." };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader title="Payment" />
      <Card>
        <CardBody className="space-y-4 text-center">
          <div className="flex justify-center" aria-hidden>
            {view.icon}
          </div>
          <h2 className="text-lg font-semibold text-navy-900">{view.title}</h2>
          <p className="text-sm text-slate-600">{view.text}</p>
          {reference ? <p className="font-mono text-xs text-slate-500">Reference: {reference.slice(0, 100)}</p> : null}
          <LinkButton href="/plans" variant="secondary">
            Back to plans
          </LinkButton>
        </CardBody>
      </Card>
    </div>
  );
}
