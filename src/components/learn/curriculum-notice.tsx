import { Info } from "lucide-react";

/** Shown wherever sample study material appears, so nobody mistakes it for an official syllabus. */
export function CurriculumNotice({ verified = false, source }: { verified?: boolean; source?: string }) {
  if (verified) {
    return (
      <p className="flex items-start gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>Curriculum mapping checked by your institution{source ? `: ${source}` : ""}.</span>
      </p>
    );
  }
  return (
    <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        The level and semester layout here is a sample arrangement. It has not been checked against an official Ghana NMC or
        institutional syllabus. Material marked <strong>Sample</strong> is study support written for NurseAcademy, not approved
        course content.
      </span>
    </p>
  );
}
