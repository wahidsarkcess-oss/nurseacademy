/** Plan names and entitlements, shared by the plans page, the admin editor and the server. */
export const PLAN_IDS = ["free", "pro", "institution"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const ENTITLEMENT_FLAGS = ["full_content", "full_exams", "advanced_analytics", "downloads", "institution_tools"] as const;
export type EntitlementFlag = (typeof ENTITLEMENT_FLAGS)[number];

export const ENTITLEMENT_LABELS: Record<EntitlementFlag | "ai_tutor_daily", string> = {
  full_content: "Every lesson, skill guide, reference table and flashcard collection",
  full_exams: "The full practice exam question bank",
  ai_tutor_daily: "AI tutor answers per day",
  advanced_analytics: "Advanced progress analytics",
  downloads: "Downloadable learning resources",
  institution_tools: "Institution tools (classes and educator dashboards)",
};

export type Entitlements = Record<EntitlementFlag, boolean> & { ai_tutor_daily: number };

export type PlanInfo = {
  plan: PlanId;
  name: string;
  priceMinor: number;
  currency: string;
  periodDays: number;
  entitlements: Entitlements;
};

export function normaliseEntitlements(raw: unknown): Entitlements {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = { ai_tutor_daily: Math.max(0, Math.floor(Number(src.ai_tutor_daily) || 0)) } as Entitlements;
  for (const key of ENTITLEMENT_FLAGS) out[key] = src[key] === true;
  return out;
}

/** 4999 GHS minor units -> "GHS 49.99". */
export function formatMoney(minor: number, currency: string): string {
  const value = (minor / 100).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currency} ${value}`;
}

export const PLAN_SUMMARIES: Record<PlanId, string> = {
  free: "Free lessons, basic practice questions and the basic reference library.",
  pro: "Full subject access, the full exam simulator, a larger AI tutor allowance and advanced analytics.",
  institution: "For schools: many student accounts, educator dashboards and class management.",
};
