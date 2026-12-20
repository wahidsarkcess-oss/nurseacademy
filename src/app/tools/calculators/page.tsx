import type { Metadata } from "next";
import Link from "next/link";
import { CloudOff } from "lucide-react";
import { CalculatorPanel } from "@/components/calculators/calculator-panel";
import { CalculatorWarning } from "@/components/calculators/calculator-warning";
import { Brand } from "@/components/shell/brand";

export const metadata: Metadata = { title: "Nursing calculators" };
// Built once at deploy time and kept by the app on this device, so it opens
// without signing in and without a connection. It holds no personal data and
// every calculation runs in the browser.
export const dynamic = "force-static";

export default function OfflineCalculatorsPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Brand href="/" />
          <Link href="/offline" className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 hover:underline">
            <CloudOff className="size-4" aria-hidden />
            Saved for offline
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <div>
          <h1 className="text-2xl font-semibold text-navy-900">Nursing calculators</h1>
          <p className="mt-1 text-sm text-slate-600">
            Dose, infusion, fluid and conversion calculations with the formula and every working step. They work without signing in, and
            without a connection once this device has opened this page online.
          </p>
        </div>
        <CalculatorWarning />
        <CalculatorPanel />
      </main>
    </div>
  );
}
