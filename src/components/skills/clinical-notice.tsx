import { ShieldAlert } from "lucide-react";

/** Separates educational guidance from authorised clinical practice. */
export function ClinicalNotice() {
  return (
    <div role="note" className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
      <p>
        <strong>Educational guidance only.</strong> These sample guides help you learn the principles of each skill. They are not an
        authorised procedure manual. In practice, always follow your institution&apos;s current protocols and perform procedures only
        under appropriate qualified supervision until you have been assessed as competent.
      </p>
    </div>
  );
}
