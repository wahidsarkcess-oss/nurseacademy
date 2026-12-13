"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { profileSchema } from "@/lib/validation/auth";
import { updateProfileAction } from "@/server/actions/profile";

type Values = z.input<typeof profileSchema>;
type Programme = { id: string; title: string; isSample: boolean; levels: { id: string; title: string }[] };

export function ProfileForm({ defaults, programmes }: { defaults: Values; programmes: Programme[] }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const form = useForm<Values>({ resolver: zodResolver(profileSchema), defaultValues: defaults });
  const programmeId = useWatch({ control: form.control, name: "programmeId" });
  const levels = programmes.find((p) => p.id === programmeId)?.levels ?? [];
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await updateProfileAction(values);
      if (res.ok) {
        toast.show(res.message ?? "Saved.");
        form.reset(values);
      } else {
        toast.show(res.error, "error");
        for (const [k, v] of Object.entries(res.fieldErrors ?? {})) form.setError(k as keyof Values, { message: v });
      }
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Full name" htmlFor="fullName" error={errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" invalid={!!errors.fullName} {...form.register("fullName")} />
      </Field>
      <Field label="Institution" htmlFor="institutionName" error={errors.institutionName?.message} hint="Your school or college of nursing.">
        <Input id="institutionName" autoComplete="organization" {...form.register("institutionName")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Programme" htmlFor="programmeId" hint="Programme structures are samples until your institution confirms them.">
          <Select
            id="programmeId"
            {...form.register("programmeId", {
              onChange: () => form.setValue("academicLevelId", ""),
            })}
          >
            <option value="">Not set</option>
            {programmes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
                {p.isSample ? " (sample)" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Level" htmlFor="academicLevelId">
          <Select id="academicLevelId" disabled={!levels.length} {...form.register("academicLevelId")}>
            <option value="">Not set</option>
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Daily study goal (minutes)" htmlFor="dailyGoalMinutes" error={errors.dailyGoalMinutes?.message}>
        <Input id="dailyGoalMinutes" type="number" inputMode="numeric" min={5} max={600} className="max-w-32" invalid={!!errors.dailyGoalMinutes} {...form.register("dailyGoalMinutes")} />
      </Field>
      <Field label="About you" htmlFor="bio" error={errors.bio?.message} hint="Optional. Up to 1,000 characters.">
        <Textarea id="bio" rows={3} {...form.register("bio")} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={pending} disabled={!form.formState.isDirty}>
          Save profile
        </Button>
      </div>
    </form>
  );
}
