import { Brand } from "@/components/shell/brand";
import { DemoBanner } from "@/components/shell/demo-banner";
import { connection } from "next/server";
import { isDemoMode } from "@/server/env";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  // Rendered per request so the demo banner reflects how this server is configured.
  await connection();
  return (
    <div className="flex min-h-screen flex-col">
      {isDemoMode() ? <DemoBanner /> : null}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="mb-6">
          <Brand href="/" />
        </div>
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">{children}</div>
        <p className="mt-6 max-w-md text-center text-xs text-slate-500">
          NurseAcademy is a study aid. Sample content is labelled and is not an official Ghana NMC syllabus or examination material.
        </p>
      </div>
    </div>
  );
}
