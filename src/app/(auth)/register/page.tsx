import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/register-form";
import { getCurrentUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Create your account</h1>
        <p className="mt-1 text-sm text-slate-600">New accounts start as student accounts on the free plan.</p>
      </div>
      <RegisterForm />
    </div>
  );
}
