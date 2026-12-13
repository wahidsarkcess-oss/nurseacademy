"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { resetPasswordAction } from "@/server/actions/auth";

type Values = z.input<typeof resetPasswordSchema>;

export function ResetPasswordForm({ token }: { token?: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { token, password: "", confirmPassword: "" } });
  const errors = form.formState.errors;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit((values) =>
        start(async () => {
          setError(null);
          const res = await resetPasswordAction(values);
          if (res && !res.ok) setError(res.error);
        }),
      )}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field label="New password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters, with a letter and a number.">
        <Input id="password" type="password" autoComplete="new-password" invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
        <Input id="confirmPassword" type="password" autoComplete="new-password" invalid={!!errors.confirmPassword} {...form.register("confirmPassword")} />
      </Field>
      <Button type="submit" className="w-full" loading={pending}>
        Save new password
      </Button>
    </form>
  );
}
