import type { AppRole } from "@/server/auth/types";

/**
 * Navigation items. Only pages that exist are listed, so nothing in the
 * menus leads nowhere. Each phase adds its pages here.
 */
export type NavItem = { href: string; label: string; icon: NavIcon; roles?: AppRole[]; mobile?: boolean };
export type NavIcon = "dashboard" | "bell" | "user" | "learn" | "search" | "exams" | "tutor" | "skills" | "calculators" | "references" | "flashcards" | "notes" | "progress" | "studio" | "admin";

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard", mobile: true },
  { href: "/learn", label: "Learning centre", icon: "learn", mobile: true },
  { href: "/exams", label: "Practice exams", icon: "exams", mobile: true },
  { href: "/flashcards", label: "Flashcards", icon: "flashcards" },
  { href: "/tutor", label: "AI tutor", icon: "tutor" },
  { href: "/skills", label: "Clinical skills", icon: "skills" },
  { href: "/calculators", label: "Calculators", icon: "calculators" },
  { href: "/references", label: "Reference library", icon: "references" },
  { href: "/notes", label: "My notes", icon: "notes" },
  { href: "/progress", label: "Progress", icon: "progress" },
  { href: "/search", label: "Search", icon: "search" },
  { href: "/notifications", label: "Notifications", icon: "bell", mobile: true },
  { href: "/profile", label: "Profile", icon: "user", mobile: true },
  { href: "/studio", label: "Content studio", icon: "studio", roles: ["educator", "admin"] },
  { href: "/admin", label: "Administration", icon: "admin", roles: ["admin"] },
];

export function navFor(role: AppRole): NavItem[] {
  return NAV_ITEMS.filter((i) => !i.roles || i.roles.includes(role));
}

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
