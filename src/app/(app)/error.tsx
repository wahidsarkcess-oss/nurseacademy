"use client";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/feedback";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorState
      title="This page could not load"
      description={
        <>
          Please try again. If it keeps happening, tell your administrator
          {error.digest ? <> and quote reference <code className="font-mono">{error.digest}</code></> : null}.
        </>
      }
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
