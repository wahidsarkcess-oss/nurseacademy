import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS, type ContentStatus } from "@/lib/validation/studio";

const TONES: Record<ContentStatus, "slate" | "amber" | "green" | "red"> = {
  draft: "slate",
  review: "amber",
  published: "green",
  archived: "red",
};

export function StatusBadge({ status }: { status: ContentStatus }) {
  return <Badge tone={TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}
