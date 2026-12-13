import { FlaskConical } from "lucide-react";

export function DemoBanner() {
  return (
    <div role="note" className="no-print flex items-center justify-center gap-2 bg-amber-400 px-4 py-1.5 text-center text-xs font-semibold text-amber-950">
      <FlaskConical className="size-4 shrink-0" aria-hidden />
      <span>
        DEMO MODE: sample accounts and sample data held in memory. Nothing here is real student data, and changes reset when the server restarts.
      </span>
    </div>
  );
}
