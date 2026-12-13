import { Info } from "lucide-react";

/** Reminds readers that reference values are general and not diagnostic thresholds. */
export function ReferenceNotice() {
  return (
    <div role="note" className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
      <p>
        <strong>For learning, not diagnosis.</strong> These are sample tables of general values. Each table shows the population, units,
        source and review date. Laboratory ranges vary between laboratories and patients, so always use the range on the patient&apos;s
        own result and your local guidance. Medication entries describe drug classes and never replace a prescription or the formulary.
      </p>
    </div>
  );
}
