/** Shared by admin pages, their client controls and the admin service. */
export const ROLES = ["student", "educator", "admin"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = { student: "Student", educator: "Educator", admin: "Administrator" };

export type AdminUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  isDemo: boolean;
  plan: string;
  createdAt: string;
  lastActiveAt: string | null;
  subjects: { id: string; title: string }[];
};

export type SubjectOption = { id: string; title: string };
