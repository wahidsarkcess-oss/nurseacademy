import type { ComponentProps } from "react";
import { cn } from "./cn";

type Tone = "navy" | "teal" | "amber" | "red" | "green" | "slate";
const tones: Record<Tone, string> = {
  navy: "bg-navy-50 text-navy-800 ring-navy-200",
  teal: "bg-teal-50 text-teal-800 ring-teal-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  green: "bg-green-50 text-green-800 ring-green-200",
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
};

export function Badge({ tone = "slate", className, ...rest }: ComponentProps<"span"> & { tone?: Tone }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", tones[tone], className)} {...rest} />;
}

/** Marks content that is sample material, not official or approved. */
export function SampleBadge({ className }: { className?: string }) {
  return (
    <Badge tone="amber" className={className} title="Sample study material written for NurseAcademy. It is not an official Ghana NMC syllabus or examination item.">
      Sample content
    </Badge>
  );
}
