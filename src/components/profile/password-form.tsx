"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { changePasswordSchema } from "@/lib/validation/auth";
import { changePasswordAction } from "@/server/actions/profile";

type Values = z.input<typeof changePasswordSchema>;

export function PasswordForm() {
  const toast = useToast();
  const [pending, start] = useTransition();
  const form = useForm<Values>({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: "", password: "", confirmPassword: "" } });
  const errors = form.formState.errors;
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await changePasswordAction(values);
      if (res.ok) {
        toast.show(res.message ?? "Password changed.");
        form.reset();
      } else {
        toast.show(res.error, "error");
        for (const [k, v] of Object.entries(res.fieldErrors ?? {})) form.setError(k as keyof Values, { message: v });
      }
    }),
  );
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Current password" htmlFor="currentPassword" error={errors.currentPassword?.message}>
        <Input id="currentPassword" type="password" autoComplete="current-password" invalid={!!errors.currentPassword} {...form.register("currentPassword")} />
      </Field>
      <Field label="New password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters, with a letter and a number.">
        <Input id="password" type="password" autoComplete="new-password" invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
        <Input id="confirmPassword" type="password" autoComplete="new-password" invalid={!!errors.confirmPassword} {...form.register("confirmPassword")} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          Change password
        </Button>
      </div>
    </form>
  );
}
