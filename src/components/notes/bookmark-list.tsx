"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { removeBookmarkAction } from "@/server/actions/notes";

type Bookmark = { id: string; kind: string; title: string; href: string };

const KIND_LABELS: Record<string, string> = {
  lesson: "Lesson",
  subject: "Subject",
  skill: "Skill",
  reference: "Reference",
  question: "Question",
  flashcard: "Flashcard",
};

function Row({ bookmark }: { bookmark: Bookmark }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  return (
    <li className="flex items-center justify-between gap-2 py-2">
      <div className="min-w-0">
        <Badge className="mr-2">{KIND_LABELS[bookmark.kind] ?? bookmark.kind}</Badge>
        {bookmark.href ? (
          <Link href={bookmark.href} className="text-sm text-slate-800 underline-offset-2 hover:underline">{bookmark.title || "Untitled"}</Link>
        ) : (
          <span className="text-sm text-slate-800">{bookmark.title || "Untitled"}</span>
        )}
      </div>
      <button
        type="button"
        disabled={pending}
        aria-label={`Remove bookmark ${bookmark.title}`}
        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
        onClick={() =>
          start(async () => {
            const result = await removeBookmarkAction(bookmark.id);
            if (!result.ok) {
              toast.show(result.error, "error");
              return;
            }
            toast.show(result.message ?? "Removed.", "success");
            router.refresh();
          })
        }
      >
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}

export function BookmarkList({ bookmarks }: { bookmarks: Bookmark[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {bookmarks.map((b) => (
        <Row key={b.id} bookmark={b} />
      ))}
    </ul>
  );
}
