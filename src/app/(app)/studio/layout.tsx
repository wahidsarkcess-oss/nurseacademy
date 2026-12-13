import { SectionNav } from "@/components/shell/section-nav";
import { studioSectionsFor } from "@/components/studio/sections";
import { requireRole } from "@/server/auth/current-user";

/** Educators and administrators only, checked on the server; the database limits educators to their subjects. */
export default async function StudioLayout({ children }: LayoutProps<"/studio">) {
  const user = await requireRole("educator", "admin");
  return (
    <div className="space-y-6">
      <SectionNav label="Content studio" root="/studio" sections={studioSectionsFor(user.role as "educator" | "admin")} />
      {children}
    </div>
  );
}
