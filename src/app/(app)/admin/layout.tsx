import { AdminNav } from "@/components/admin/admin-nav";
import { requireRole } from "@/server/auth/current-user";

/** Every page under /admin needs the admin role, checked on the server. Database rules check it again. */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireRole("admin");
  return (
    <div className="space-y-6">
      <AdminNav />
      {children}
    </div>
  );
}
