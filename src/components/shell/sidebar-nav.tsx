"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { isActive, type NavItem } from "./nav";
import { NavIcon } from "./nav-icon";

export function SidebarNav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="space-y-1">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-white/10 text-white" : "text-navy-100 hover:bg-white/5 hover:text-white",
            )}
          >
            <NavIcon name={item.icon} className={cn("size-5", active ? "text-teal-300" : "text-navy-300")} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ items, unread }: { items: NavItem[]; unread: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto flex max-w-lg justify-around">
        {items
          .filter((i) => i.mobile)
          .map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn("relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", active ? "text-teal-700" : "text-slate-500")}
                >
                  <NavIcon name={item.icon} className="size-5" />
                  {item.label}
                  {item.icon === "bell" && unread > 0 ? (
                    <span className="absolute right-[calc(50%-18px)] top-1 rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">{unread > 9 ? "9+" : unread}</span>
                  ) : null}
                </Link>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
