import { z } from "zod";

export const ANNOUNCEMENT_AUDIENCES = ["all", "student", "educator"] as const;
export const AUDIENCE_LABELS: Record<(typeof ANNOUNCEMENT_AUDIENCES)[number], string> = {
  all: "Everyone",
  student: "Students",
  educator: "Educators",
};

export const announcementSchema = z.object({
  title: z.string().trim().min(2, "Enter a title.").max(200),
  body: z.string().trim().min(1, "Write the announcement.").max(5000),
  audience: z.enum(ANNOUNCEMENT_AUDIENCES),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;
