import { Info } from "lucide-react";

/** Says plainly that these are practice questions, not official papers. */
export function PracticeNotice() {
  return (
    <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
      <p>
        These are <strong>practice questions</strong> written for NurseAcademy. They are not official examination papers or past
        questions, and they are not approved by the Nursing and Midwifery Council of Ghana. Use them to check your understanding,
        and confirm anything important against your course notes and current local protocols.
      </p>
    </div>
  );
}
