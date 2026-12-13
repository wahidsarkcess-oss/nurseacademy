import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm, type DemoAccount } from "@/components/auth/login-form";
import { FormAlert } from "@/components/ui/form";
import { getCurrentUser } from "@/server/auth/current-user";
import { isDemoMode } from "@/server/env";
import { DEMO_ACCOUNTS } from "@/server/db/demo-accounts";

export const metadata: Metadata = { title: "Sign in" };

const reasons: Record<string, { tone: "info" | "error" | "success"; text: string }> = {
  inactive: { tone: "error", text: "This account has been deactivated. Contact your administrator." },
  "link-expired": { tone: "error", text: "That link has expired or was already used. Please request a new one." },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  if (await getCurrentUser()) redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
  const reason = typeof params.reason === "string" ? reasons[params.reason] : undefined;
  const demoAccounts: DemoAccount[] = isDemoMode()
    ? DEMO_ACCOUNTS.map((a) => ({ role: a.role, label: a.roleLabel, email: a.email, password: a.password, description: a.description }))
    : [];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Sign in</h1>
        <p className="mt-1 text-sm text-slate-600">Welcome back. Pick up your studies where you left off.</p>
      </div>
      {params.signedOut ? <FormAlert tone="success">You have signed out.</FormAlert> : null}
      {reason ? <FormAlert tone={reason.tone}>{reason.text}</FormAlert> : null}
      <LoginForm next={next} demoAccounts={demoAccounts} />
    </div>
  );
}
