import { Bell, LayoutDashboard, UserRound } from "lucide-react";
import type { NavIcon as NavIconName } from "./nav";

const icons = { dashboard: LayoutDashboard, bell: Bell, user: UserRound } satisfies Record<NavIconName, unknown>;

export function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  const Icon = icons[name];
  return <Icon className={className} aria-hidden />;
}
