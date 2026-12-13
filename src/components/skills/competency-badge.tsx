import { Badge } from "@/components/ui/badge";
import type { CompetencyStatus } from "@/server/services/skills";

const LABELS: Record<CompetencyStatus, string> = {
  learning: "Learning",
  practising: "Practising",
  self_assessed_competent: "Self-assessed competent",
};

export function CompetencyBadge({ status }: { status: CompetencyStatus | null }) {
  if (!status) return <Badge tone="slate">Not started</Badge>;
  const tone = status === "self_assessed_competent" ? "green" : status === "practising" ? "teal" : "navy";
  return <Badge tone={tone}>{LABELS[status]}</Badge>;
}
