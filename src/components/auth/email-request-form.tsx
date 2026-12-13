"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import type { ActionResult } from "@/lib/action-result";
import { DemoLink } from "./demo-link";

/** A one-field form that asks the server to email a link (reset or verification). */
export function EmailRequestForm({
  action,
  submitLabel,
  defaultEmail = "",
  demoLinkLabel,
}: {
  action: (input: { email: string }) => Promise<ActionResult<{ demoLink?: string }>>;
  submitLabel: string;
  defaultEmail?: string;
  demoLinkLabel: string;
}) {
  const [pending, start] = useTransition();
  const [email, setEmail] = useState(defaultEmail);
  const [result, setResult] = useState<ActionResult<{ demoLink?: string }> | null>(null);
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setResult(await action({ email })));
      }}
    >
      {result ? result.ok ? <FormAlert tone="success">{result.message}</FormAlert> : <FormAlert>{result.error}</FormAlert> : null}
      {result?.ok && result.data?.demoLink ? <DemoLink href={result.data.demoLink} label={demoLinkLabel} /> : null}
      <Field label="Email address" htmlFor="email" error={!result?.ok ? result?.fieldErrors?.email : undefined}>
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Button type="submit" className="w-full" loading={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
