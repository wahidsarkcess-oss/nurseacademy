"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { signInSchema, type SignInInput } from "@/lib/validation/auth";
import { signInAction } from "@/server/actions/auth";

export type DemoAccount = { role: string; label: string; email: string; password: string; description: string };

export function LoginForm({ next, demoAccounts }: { next?: string; demoAccounts: DemoAccount[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ message: string; unverified: boolean } | null>(null);
  const form = useForm<SignInInput>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });
  const errors = form.formState.errors;

  const submit = (values: SignInInput) =>
    start(async () => {
      setError(null);
      const res = await signInAction(values, next);
      // On success the action redirects, so a result here is always a failure.
      if (res && !res.ok) setError({ message: res.error, unverified: res.fieldErrors?.email === "unverified" });
    });

  return (
    <div className="space-y-6">
      {demoAccounts.length ? (
        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-700">Try a demo account</p>
          <div className="grid gap-2">
            {demoAccounts.map((a) => (
              <button
                key={a.role}
                type="button"
                disabled={pending}
                onClick={() => submit({ email: a.email, password: a.password })}
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left hover:border-teal-400 hover:bg-teal-50 disabled:opacity-60"
              >
                <span>
                  <span className="block text-sm font-semibold text-navy-900">Sign in as demo {a.label.toLowerCase()}</span>
                  <span className="block text-xs text-slate-500">{a.description}</span>
                </span>
                <span className="text-xs font-medium text-teal-700">Demo</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 pt-2 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" /> or sign in with email <span className="h-px flex-1 bg-slate-200" />
          </div>
        </div>
      ) : null}

      <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
        {error ? (
          <FormAlert>
            {error.message}{" "}
            {error.unverified ? (
              <Link className="font-medium underline" href={`/verify-email?email=${encodeURIComponent(form.getValues("email"))}`}>
                Send the link again
              </Link>
            ) : null}
          </FormAlert>
        ) : null}
        <Field label="Email address" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" invalid={!!errors.email} {...form.register("email")} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message}>
          <Input id="password" type="password" autoComplete="current-password" invalid={!!errors.password} {...form.register("password")} />
        </Field>
        <div className="flex justify-end text-sm">
          <Link href="/forgot-password" className="font-medium text-teal-700 hover:underline">
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" className="w-full" loading={pending}>
          Sign in
        </Button>
      </form>
      <p className="text-center text-sm text-slate-600">
        New to NurseAcademy?{" "}
        <Link href="/register" className="font-medium text-teal-700 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
