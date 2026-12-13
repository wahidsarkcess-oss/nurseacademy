"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { startExamAction } from "@/server/actions/exams";

export function StartExamButton({ examinationId, label = "Start", disabled }: { examinationId: string; label?: string; disabled?: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  return (
    <Button
      size="sm"
      variant="accent"
      disabled={disabled}
      loading={pending}
      icon={<Play className="size-4" aria-hidden />}
      onClick={() =>
        start(async () => {
          const result = await startExamAction({ examinationId });
          if (result.ok && result.data) router.push(`/exams/attempts/${result.data.attemptId}`);
          else if (!result.ok) toast.show(result.error, "error");
        })
      }
    >
      {label}
    </Button>
  );
}
