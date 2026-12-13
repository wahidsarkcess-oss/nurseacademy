"use client";

import { useState, useTransition } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { toggleBookmarkAction } from "@/server/actions/learning";

export function BookmarkButton({ kind, refId, bookmarked }: { kind: "lesson" | "subject" | "skill" | "reference"; refId: string; bookmarked: boolean }) {
  const [on, setOn] = useState(bookmarked);
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <Button
      variant="secondary"
      loading={pending}
      aria-pressed={on}
      icon={on ? <BookmarkCheck className="size-4 text-teal-600" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
      onClick={() =>
        start(async () => {
          const result = await toggleBookmarkAction({ kind, refId });
          if (result.ok) {
            setOn(result.data?.bookmarked ?? !on);
            toast.show(result.message ?? "Saved.", "success");
          } else toast.show(result.error, "error");
        })
      }
    >
      {on ? "Bookmarked" : "Bookmark"}
    </Button>
  );
}
