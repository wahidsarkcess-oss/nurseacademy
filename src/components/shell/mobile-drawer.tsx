"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { NavItem } from "./nav";
import { SidebarNav } from "./sidebar-nav";
import { Brand } from "./brand";

export function MobileDrawer({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <button type="button" className="rounded-lg p-2 text-navy-900 hover:bg-slate-100 lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}>
        <Menu className="size-5" />
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === ref.current) setOpen(false);
        }}
        className="m-0 h-full max-h-none w-72 max-w-[85vw] bg-navy-900 p-0 backdrop:bg-navy-950/50"
      >
        <div className="flex h-full flex-col p-4">
          <div className="mb-6 flex items-center justify-between">
            <Brand light />
            <button type="button" className="rounded-lg p-2 text-navy-100 hover:bg-white/10" aria-label="Close menu" onClick={() => setOpen(false)}>
              <X className="size-5" />
            </button>
          </div>
          <SidebarNav items={items} onNavigate={() => setOpen(false)} />
        </div>
      </dialog>
    </>
  );
}
