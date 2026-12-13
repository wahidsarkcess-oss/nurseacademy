import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { CalculatorPanel } from "@/components/calculators/calculator-panel";
import { PageHeader } from "@/components/ui/feedback";
import { requireUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Nursing calculators" };

export default async function CalculatorsPage() {
  await requireUser();
  return (
    <div className="space-y-6">
      <PageHeader title="Nursing calculators" description="Dose, infusion, fluid and conversion calculations with the formula and every working step." />
      <div role="alert" className="flex gap-3 rounded-2xl border-2 border-red-300 bg-red-50 px-4 py-4 text-sm text-red-900">
        <ShieldAlert className="mt-0.5 size-6 shrink-0" aria-hidden />
        <div className="space-y-1">
          <p className="text-base font-semibold">Every medication calculation must be independently checked before clinical use.</p>
          <p>
            These calculators are for learning and practice. They use standard textbook formulas, which may differ from your
            institution&apos;s protocols, rounding rules and equipment. Always work the answer out yourself, have it checked as your
            policy requires, and follow the prescription.
          </p>
        </div>
      </div>
      <CalculatorPanel />
    </div>
  );
}
