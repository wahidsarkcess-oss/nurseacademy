"use client";

import { useTransition } from "react";
import { BookmarkCheck, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { setEnrolmentAction } from "@/server/actions/learning";

export function EnrolButton({ subjectId, enrolled }: { subjectId: string; enrolled: boolean }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <Button
      variant={enrolled ? "secondary" : "accent"}
      loading={pending}
      icon={enrolled ? <BookmarkCheck className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
      onClick={() =>
        start(async () => {
          const result = await setEnrolmentAction(subjectId, !enrolled);
          if (result.ok) toast.show(result.message ?? "Saved.", "success");
          else toast.show(result.error, "error");
        })
      }
    >
      {enrolled ? "Remove from my subjects" : "Add to my subjects"}
    </Button>
  );
}
