import { AppShell } from "@/components/shell/app-shell";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { isDemoMode } from "@/server/env";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [{ unread }] = await asCurrentUser((sql) =>
    sql.query<{ unread: number }>("select count(*)::int as unread from public.notifications where user_id = $1 and read_at is null", [user.id]),
  );
  return (
    <AppShell user={user} unread={unread} demo={isDemoMode()}>
      {children}
    </AppShell>
  );
}
