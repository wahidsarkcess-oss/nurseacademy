/** Admin sections that have a page. Add one here only when its page exists. */
export const ADMIN_SECTIONS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "People" },
  { href: "/admin/announcements", label: "Announcements" },
  { href: "/admin/plans", label: "Plans and payments" },
  { href: "/admin/audit", label: "Audit log" },
] as const;
