import { SectionNav } from "@/components/shell/section-nav";
import { STUDIO_SECTIONS } from "@/components/studio/sections";
import { requireRole } from "@/server/auth/current-user";

/** Educators and administrators only, checked on the server; the database limits educators to their subjects. */
export default async function StudioLayout({ children }: LayoutProps<"/studio">) {
  await requireRole("educator", "admin");
  return (
    <div className="space-y-6">
      <SectionNav label="Content studio" root="/studio" sections={STUDIO_SECTIONS} />
      {children}
    </div>
  );
}
