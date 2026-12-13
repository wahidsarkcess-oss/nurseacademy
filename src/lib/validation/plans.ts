import { z } from "zod";
import { ENTITLEMENT_FLAGS, PLAN_IDS } from "@/lib/plans";

const flags = Object.fromEntries(ENTITLEMENT_FLAGS.map((k) => [k, z.boolean()])) as Record<(typeof ENTITLEMENT_FLAGS)[number], z.ZodBoolean>;

export const planEditSchema = z.object({
  plan: z.enum(PLAN_IDS),
  name: z.string().trim().min(2, "Give the plan a name.").max(60, "Keep the name under 60 characters."),
  /** Price in the main unit as typed, for example "49.99". */
  price: z
    .string()
    .trim()
    .regex(/^\d{1,6}(\.\d{1,2})?$/, "Enter a price like 49.99, with at most two decimal places."),
  periodDays: z.coerce.number().int("Use whole days.").min(1, "At least 1 day.").max(366, "At most 366 days."),
  entitlements: z.object({ ...flags, ai_tutor_daily: z.coerce.number().int().min(0, "0 or more.").max(1000, "At most 1000.") }),
});
export type PlanEditInput = z.infer<typeof planEditSchema>;

export function priceToMinor(price: string): number {
  const [whole, frac = ""] = price.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** An administrator giving someone a plan by hand, after they paid another way. */
export const manualGrantSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter the email address of the person's account."),
  plan: z.enum(["pro", "institution"], { message: "Choose Student Pro or Institution." }),
  days: z.coerce.number().int("Use whole days.").min(1, "At least 1 day.").max(366, "At most 366 days."),
  note: z.string().trim().min(3, "Add a note, such as the mobile money reference.").max(300, "Keep the note under 300 characters."),
});
export type ManualGrantForm = z.infer<typeof manualGrantSchema>;

export const endGrantSchema = z.object({
  id: z.string().uuid(),
  note: z.string().trim().max(300, "Keep the note under 300 characters.").default(""),
});
