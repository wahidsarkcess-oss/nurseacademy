import type { Metadata } from "next";
import Link from "next/link";
import { CalculatorPanel } from "@/components/calculators/calculator-panel";
import { CalculatorWarning } from "@/components/calculators/calculator-warning";
import { PageHeader } from "@/components/ui/feedback";
import { requireUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Nursing calculators" };

export default async function CalculatorsPage() {
  await requireUser();
  return (
    <div className="space-y-6">
      <PageHeader title="Nursing calculators" description="Dose, infusion, fluid and conversion calculations with the formula and every working step." />
      <CalculatorWarning />
      <CalculatorPanel />
      <p className="text-sm text-slate-600">
        The same calculators work without signing in and without a connection, once this device has opened them online:{" "}
        <Link href="/tools/calculators" className="font-medium text-teal-700 underline">
          offline calculators
        </Link>
        .
      </p>
    </div>
  );
}
