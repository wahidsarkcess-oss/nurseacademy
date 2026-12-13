import { MailWarning } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmailRequestForm } from "@/components/auth/email-request-form";
import { resendVerificationAction } from "@/server/actions/auth";

export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email : "";
  return (
    <div className="space-y-6">
      <div className="text-center">
        <MailWarning className="mx-auto size-10 text-amber-500" aria-hidden />
        <h1 className="mt-2 text-xl font-bold text-navy-900">Verify your email address</h1>
        <p className="mt-1 text-sm text-slate-600">You need to verify your email before you can use NurseAcademy. We can send the link again.</p>
      </div>
      <EmailRequestForm action={resendVerificationAction} submitLabel="Send verification link" defaultEmail={email} demoLinkLabel="Verify my email address" />
      <p className="text-center text-sm">
        <Link href="/login" className="font-medium text-teal-700 hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
