"use client";

import { ChevronDown, CloudOff, CreditCard, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SignOutButton } from "@/components/offline/sign-out-button";

const roleLabel = { student: "Student", educator: "Educator", admin: "Administrator" } as const;

export function ProfileMenu({
  name,
  email,
  role,
  plan,
  freeForEveryone = false,
}: {
  name: string;
  email: string;
  role: keyof typeof roleLabel;
  plan: string;
  freeForEveryone?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Account menu for ${name}`}
        className="flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-slate-100"
      >
        <Avatar name={name} className="size-8" />
        <span className="hidden max-w-[10rem] truncate text-sm font-medium text-navy-900 sm:block">{name}</span>
        <ChevronDown className="size-4 text-slate-500" aria-hidden />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
          <div className="border-b border-slate-100 px-3 pb-3 pt-1">
            <p className="truncate text-sm font-semibold text-navy-900">{name}</p>
            <p className="truncate text-xs text-slate-500">{email}</p>
            <div className="mt-2 flex gap-1.5">
              <Badge tone="navy">{roleLabel[role]}</Badge>
              <Badge tone="teal">
                {plan === "institution" ? "Institution" : freeForEveryone ? "Everything free" : plan === "pro" ? "Student Pro" : "Free plan"}
              </Badge>
            </div>
          </div>
          <Link role="menuitem" href="/profile" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <UserRound className="size-4" aria-hidden /> Profile and settings
          </Link>
          {freeForEveryone ? null : (
            <Link role="menuitem" href="/plans" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
              <CreditCard className="size-4" aria-hidden /> Plans
            </Link>
          )}
          <Link role="menuitem" href="/offline" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <CloudOff className="size-4" aria-hidden /> Saved for offline
          </Link>
          <SignOutButton />
        </div>
      ) : null}
    </div>
  );
}
