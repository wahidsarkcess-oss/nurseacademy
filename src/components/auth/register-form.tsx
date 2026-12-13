"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { signUpSchema } from "@/lib/validation/auth";
import { signUpAction } from "@/server/actions/auth";
import { DemoLink } from "./demo-link";

type Values = z.input<typeof signUpSchema>;

export function RegisterForm() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ email: string; demoLink?: string } | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: "", email: "", password: "", confirmPassword: "", acceptNotice: false as unknown as true },
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      setError(null);
      const res = await signUpAction(values);
      if (!res) return;
      if (!res.ok) {
        setError(res.error);
        for (const [k, v] of Object.entries(res.fieldErrors ?? {})) form.setError(k as keyof Values, { message: v });
        return;
      }
      setDone({ email: res.data?.email ?? values.email, demoLink: res.data?.demoLink });
    }),
  );

  if (done) {
    return (
      <div className="space-y-4 text-center">
        <MailCheck className="mx-auto size-10 text-teal-600" aria-hidden />
        <h2 className="text-lg font-semibold text-navy-900">Check your email</h2>
        <p className="text-sm text-slate-600">
          We sent a verification link to <strong>{done.email}</strong>. Open it to finish creating your account.
        </p>
        {done.demoLink ? <DemoLink href={done.demoLink} label="Verify my email address" /> : null}
        <p className="text-sm text-slate-600">
          No email after a few minutes?{" "}
          <Link className="font-medium text-teal-700 hover:underline" href={`/verify-email?email=${encodeURIComponent(done.email)}`}>
            Send it again
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field label="Full name" htmlFor="fullName" error={errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" invalid={!!errors.fullName} {...form.register("fullName")} />
      </Field>
      <Field label="Email address" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" invalid={!!errors.email} {...form.register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters, with a letter and a number.">
        <Input id="password" type="password" autoComplete="new-password" invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <Field label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
        <Input id="confirmPassword" type="password" autoComplete="new-password" invalid={!!errors.confirmPassword} {...form.register("confirmPassword")} />
      </Field>
      <div>
        <label className="flex items-start gap-3 text-sm text-slate-700">
          <input type="checkbox" className="mt-0.5 size-4 accent-teal-600" {...form.register("acceptNotice")} />
          <span>
            I understand NurseAcademy is a study aid. It does not replace my programme&apos;s official curriculum, my lecturers or supervised clinical practice.
          </span>
        </label>
        {errors.acceptNotice ? <p className="mt-1 text-sm text-red-600">{errors.acceptNotice.message}</p> : null}
      </div>
      <Button type="submit" className="w-full" loading={pending}>
        Create account
      </Button>
      <p className="text-center text-sm text-slate-600">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-teal-700 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
