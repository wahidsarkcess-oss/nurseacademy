"use client";

import { useState, useTransition } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { useToast } from "@/components/ui/toast";
import { toggleSavedQuestionAction } from "@/server/actions/exams";

export function SaveQuestionButton({ questionId, saved: initial }: { questionId: string; saved: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <Button
      size="sm"
      variant="ghost"
      loading={pending}
      aria-pressed={saved}
      icon={<Star className={cn("size-4", saved && "fill-amber-400 text-amber-500")} aria-hidden />}
      onClick={() =>
        start(async () => {
          const res = await toggleSavedQuestionAction(questionId);
          if (res.ok && res.data) {
            setSaved(res.data.saved);
            toast.show(res.message ?? "Saved.", "success");
          } else if (!res.ok) toast.show(res.error, "error");
        })
      }
    >
      {saved ? "Saved" : "Save question"}
    </Button>
  );
}
