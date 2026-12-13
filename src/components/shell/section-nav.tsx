"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";

/** Pill links between the pages of one area, such as Administration or the content studio. */
export function SectionNav({ label, root, sections }: { label: string; root: string; sections: readonly { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
      {sections.map((s) => {
        const active = s.href === root ? pathname === root || (pathname.startsWith(`${root}/`) && !sections.some((o) => o.href !== root && pathname.startsWith(o.href))) : pathname === s.href || pathname.startsWith(`${s.href}/`);
        return (
          <Link
            key={s.href}
            href={s.href as "/"}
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
