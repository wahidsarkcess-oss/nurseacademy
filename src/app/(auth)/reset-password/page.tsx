import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { FormAlert } from "@/components/ui/form";
import { getSessionIdentity } from "@/server/auth/current-user";
import { isDemoMode } from "@/server/env";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : undefined;
  // Production: the emailed link signs the person in with a recovery session first.
  const usable = isDemoMode() ? Boolean(token) : Boolean(await getSessionIdentity());
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Choose a new password</h1>
      </div>
      {usable ? (
        <ResetPasswordForm token={token} />
      ) : (
        <FormAlert>
          This reset link is missing or has expired.{" "}
          <Link className="font-medium underline" href="/forgot-password">
            Request a new link
          </Link>
          .
        </FormAlert>
      )}
    </div>
  );
}
