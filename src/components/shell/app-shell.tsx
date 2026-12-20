import { Bell } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { CurrentUser } from "@/server/auth/types";
import { OfflineProvider, OfflineStatusBar } from "@/components/offline/offline-provider";
import { Brand } from "./brand";
import { DemoBanner } from "./demo-banner";
import { MobileDrawer } from "./mobile-drawer";
import { navFor } from "./nav";
import { ProfileMenu } from "./profile-menu";
import { TopSearch } from "./top-search";
import { BottomNav, SidebarNav } from "./sidebar-nav";

export function AppShell({ user, unread, demo, children }: { user: CurrentUser; unread: number; demo: boolean; children: ReactNode }) {
  const items = navFor(user.role);
  return (
    <OfflineProvider userId={user.id}>
    <div className="min-h-screen">
      {demo ? <DemoBanner /> : null}
      <OfflineStatusBar />
      <div className="flex">
        <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-navy-900 p-4 lg:flex">
          <div className="mb-8 px-2 pt-1">
            <Brand light />
          </div>
          <SidebarNav items={items} />
          <p className="mt-auto px-2 text-xs leading-relaxed text-navy-300">
            Study support only. Always follow your institution&apos;s protocols and qualified supervision in clinical practice.
          </p>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
            <MobileDrawer items={items} />
            <div className="lg:hidden">
              <Brand />
            </div>
            <TopSearch />
            <div className="ml-auto flex items-center gap-2">
              <Link href="/notifications" className="relative rounded-lg p-2 text-navy-900 hover:bg-slate-100" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
                <Bell className="size-5" aria-hidden />
                {unread > 0 ? (
                  <span className="absolute right-1 top-1 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-4 text-white">{unread > 9 ? "9+" : unread}</span>
                ) : null}
              </Link>
              <ProfileMenu name={user.fullName} email={user.email} role={user.role} plan={user.plan} freeForEveryone={user.freeForEveryone} />
            </div>
          </header>
          <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 lg:pb-10">
            {children}
          </main>
        </div>
      </div>
      <BottomNav items={items} unread={unread} />
    </div>
    </OfflineProvider>
  );
}
