import type { Metadata } from "next";
import { FreeForEveryoneSwitch } from "@/components/admin/free-for-everyone";
import { ManualGrantForm, ManualGrantList } from "@/components/admin/manual-grants";
import { PlanEditor } from "@/components/admin/plan-editor";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { formatMoney } from "@/lib/plans";
import { formatDateTime } from "@/lib/format";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { isDemoMode } from "@/server/env";
import { paymentProvider } from "@/server/payments/config";
import { isFreeForEveryone, listManualGrants, listPaymentsForAdmin, loadPlans } from "@/server/services/billing";

export const metadata: Metadata = { title: "Plans and payments" };

const TONE: Record<string, "green" | "amber" | "red" | "slate"> = { verified: "green", pending: "amber", failed: "red", refunded: "slate" };

export default async function AdminPlansPage() {
  await requireRole("admin");
  const [plans, payments, grants, free] = await asCurrentUser(
    async (sql) => [await loadPlans(sql), await listPaymentsForAdmin(sql), await listManualGrants(sql), await isFreeForEveryone(sql)] as const,
  );
  const planName = (id: string) => plans.find((x) => x.plan === id)?.name ?? id;
  const pro = plans.find((x) => x.plan === "pro");
  const provider = paymentProvider();
  return (
    <>
      <PageHeader title="Plans and payments" description="Set what each plan costs and includes. Changes are recorded in the audit log." />
      <Card className="mb-6">
        <CardBody className="text-sm text-slate-700">
          {isDemoMode() ? (
            <p>Demo mode: people can try paid plans as labelled demo plans. No payments are taken.</p>
          ) : provider ? (
            <p>
              Payments are handled by <span className="font-semibold">{provider.label}</span>. A plan starts only after the server confirms each
              payment with {provider.label}.
            </p>
          ) : (
            <p>
              Payments are not set up, so paid plans can&apos;t be bought. Set PAYMENT_PROVIDER and the provider&apos;s keys in the server settings (see the
              README) to turn them on.
            </p>
          )}
        </CardBody>
      </Card>
      <div className="space-y-6">
        <Card>
          <CardHeader
            title="Free for everyone"
            description="Give every signed-in account Student Pro access and stop all selling. Use this for a free launch, for example on a free hosting plan that doesn't allow selling."
          />
          <CardBody>
            <FreeForEveryoneSwitch on={free} />
          </CardBody>
        </Card>
        {plans.map((plan) => (
          <Card key={plan.plan}>
            <CardHeader title={plan.name} description={plan.plan === "free" ? "Everyone without a paid plan." : undefined} />
            <CardBody>
              <PlanEditor plan={plan} />
            </CardBody>
          </Card>
        ))}
        <Card>
          <CardHeader
            title="Give a plan by hand"
            description="For people who paid you another way, such as mobile money, while online payments are not set up. Check that the money arrived first."
          />
          <CardBody className="space-y-6">
            <ManualGrantForm proName={planName("pro")} institutionName={planName("institution")} proDays={pro?.periodDays ?? 30} />
            <div>
              <h3 className="mb-2 text-sm font-semibold text-navy-900">Running plans given by hand</h3>
              <ManualGrantList grants={grants.map((g) => ({ id: g.id, email: g.email, planName: planName(g.plan), endsAt: g.endsAt, grantedAt: g.grantedAt, note: g.note }))} />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent payments" description="The latest 100. Paid means the payment provider confirmed it." />
          <CardBody>
            {payments.length === 0 ? (
              <EmptyState title="No payments yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">When</th>
                      <th className="py-2 pr-4">Account</th>
                      <th className="py-2 pr-4">Plan</th>
                      <th className="py-2 pr-4">Amount</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Reference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-4 whitespace-nowrap">{formatDateTime(p.createdAt)}</td>
                        <td className="py-2 pr-4">{p.email ?? "Deleted account"}</td>
                        <td className="py-2 pr-4">{plans.find((x) => x.plan === p.plan)?.name}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{formatMoney(p.amountMinor, p.currency)}</td>
                        <td className="py-2 pr-4">
                          <Badge tone={TONE[p.status] ?? "slate"}>{p.status === "verified" ? "Paid" : p.status === "pending" ? "Not finished" : p.status === "failed" ? "Not paid" : "Refunded"}</Badge>
                        </td>
                        <td className="py-2 font-mono text-xs">{p.reference}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
