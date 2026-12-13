"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { ADMIN_SECTIONS } from "./sections";


export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Administration" className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
      {ADMIN_SECTIONS.map((s) => {
        const active = s.href === "/admin" ? pathname === "/admin" : pathname === s.href || pathname.startsWith(`${s.href}/`);
        return (
          <Link
            key={s.href}
            href={s.href}
            aria-current={active ? "page" : undefined}
            className={cn("rounded-lg px-3 py-1.5 text-sm font-medium", active ? "bg-white text-navy-900 shadow-sm" : "text-slate-600 hover:text-navy-900")}
          >
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}
