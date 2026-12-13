import { Bell, BookOpen, Bot, ClipboardCheck, LayoutDashboard, Search, UserRound } from "lucide-react";
import type { NavIcon as NavIconName } from "./nav";

const icons = { dashboard: LayoutDashboard, bell: Bell, user: UserRound, learn: BookOpen, search: Search, exams: ClipboardCheck, tutor: Bot } satisfies Record<NavIconName, unknown>;

export function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  const Icon = icons[name];
  return <Icon className={className} aria-hidden />;
}
