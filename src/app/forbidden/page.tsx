import { ShieldAlert } from "lucide-react";
import { LinkButton } from "@/components/ui/button";

export const metadata = { title: "No access" };

export default function Forbidden() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <ShieldAlert className="size-10 text-amber-500" aria-hidden />
      <h1 className="mt-3 text-2xl font-bold text-navy-900">You don&apos;t have access to that page</h1>
      <p className="mt-2 max-w-md text-slate-600">Your account&apos;s role does not include this area. If you think it should, ask an administrator.</p>
      <LinkButton href="/dashboard" className="mt-6">
        Back to your dashboard
      </LinkButton>
    </main>
  );
}
