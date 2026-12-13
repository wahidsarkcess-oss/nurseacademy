import { ADMIN_SECTIONS } from "@/components/admin/sections";
import { SectionNav } from "@/components/shell/section-nav";
import { requireRole } from "@/server/auth/current-user";

/** Every page under /admin needs the admin role, checked on the server. Database rules check it again. */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireRole("admin");
  return (
    <div className="space-y-6">
      <SectionNav label="Administration" root="/admin" sections={ADMIN_SECTIONS} />
      {children}
    </div>
  );
}
