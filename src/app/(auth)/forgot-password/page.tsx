import type { Metadata } from "next";
import Link from "next/link";
import { EmailRequestForm } from "@/components/auth/email-request-form";
import { forgotPasswordAction } from "@/server/actions/auth";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Reset your password</h1>
        <p className="mt-1 text-sm text-slate-600">Enter your account&apos;s email address and we&apos;ll send you a link to choose a new password.</p>
      </div>
      <EmailRequestForm action={forgotPasswordAction} submitLabel="Send reset link" demoLinkLabel="Choose a new password" />
      <p className="text-center text-sm">
        <Link href="/login" className="font-medium text-teal-700 hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
