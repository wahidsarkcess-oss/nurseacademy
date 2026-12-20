"use client";

import { CloudDownload, CloudOff, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/format";
import { deleteDeck, deleteLesson, deleteReference, getDeck, getLesson, getReference, saveDeck, saveLesson, saveReference } from "@/lib/offline/store";
import type { OfflineDeck, OfflineLesson, OfflineReference } from "@/lib/offline/types";
import { useOffline } from "./offline-provider";

type Target =
  | { kind: "lesson"; id: string; subject: string; lesson: string }
  | { kind: "deck"; id: string }
  | { kind: "reference"; id: string; slug: string };

function SaveOfflineButton({ target, label }: { target: Target; label: string }) {
  const offline = useOffline();
  const toast = useToast();
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const userId = offline?.userId;
  const ready = Boolean(offline?.supported && userId);

  useEffect(() => {
    if (!ready || !userId) return;
    let cancelled = false;
    const read =
      target.kind === "lesson" ? getLesson(userId, target.id) : target.kind === "deck" ? getDeck(userId, target.id) : getReference(userId, target.id);
    read.then((item) => !cancelled && setSavedAt(item?.savedAt ?? null)).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [ready, userId, target.kind, target.id, offline?.version]);

  if (!ready || !userId || !offline) return null;

  async function save() {
    if (!userId) return;
    setBusy(true);
    try {
      const url =
        target.kind === "lesson"
          ? `/api/offline/lesson?subject=${encodeURIComponent(target.subject)}&lesson=${encodeURIComponent(target.lesson)}`
          : target.kind === "deck"
            ? `/api/offline/deck?id=${encodeURIComponent(target.id)}`
            : `/api/offline/reference?slug=${encodeURIComponent(target.slug)}`;
      const res = await fetch(url, { credentials: "same-origin" });
      const body = (await res.json().catch(() => ({}))) as { lesson?: OfflineLesson; deck?: OfflineDeck; reference?: OfflineReference; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Couldn't save it for offline use. Please try again.");
      const now = new Date().toISOString();
      if (target.kind === "lesson" && body.lesson) {
        const before = await getLesson(userId, target.id);
        await saveLesson(userId, { ...body.lesson, savedAt: now, completedOffline: before?.completedOffline });
      } else if (target.kind === "deck" && body.deck) await saveDeck(userId, { ...body.deck, savedAt: now });
      else if (target.kind === "reference" && body.reference) await saveReference(userId, { ...body.reference, savedAt: now });
      else throw new Error("Couldn't save it for offline use. Please try again.");
      setSavedAt(now);
      offline?.changed();
      toast.show(savedAt ? "Offline copy updated." : "Saved on this device. You can open it without a connection.", "success");
    } catch (err) {
      toast.show(err instanceof Error ? err.message : "Couldn't save it for offline use.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!userId) return;
    setBusy(true);
    try {
      if (target.kind === "lesson") await deleteLesson(userId, target.id);
      else if (target.kind === "deck") await deleteDeck(userId, target.id);
      else await deleteReference(userId, target.id);
      setSavedAt(null);
      offline?.changed();
      toast.show("Removed from this device.", "success");
    } finally {
      setBusy(false);
    }
  }

  if (!savedAt) {
    return (
      <Button variant="secondary" size="sm" onClick={save} loading={busy} disabled={!offline.online} icon={<CloudDownload className="size-4" aria-hidden />}>
        {label}
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-1 font-medium text-teal-800">
        <CloudOff className="size-3.5" aria-hidden /> Available offline
      </span>
      <span>Saved {formatDateTime(savedAt)}</span>
      <Button variant="ghost" size="sm" onClick={save} loading={busy} disabled={!offline.online}>
        Update
      </Button>
      <Button variant="ghost" size="sm" onClick={remove} disabled={busy} icon={<Trash2 className="size-4" aria-hidden />}>
        Remove
      </Button>
    </div>
  );
}

export function SaveLessonOffline({ id, subject, lesson }: { id: string; subject: string; lesson: string }) {
  return <SaveOfflineButton target={{ kind: "lesson", id, subject, lesson }} label="Save for offline" />;
}

export function SaveDeckOffline({ id }: { id: string }) {
  return <SaveOfflineButton target={{ kind: "deck", id }} label="Save deck for offline" />;
}

export function SaveReferenceOffline({ id, slug }: { id: string; slug: string }) {
  return <SaveOfflineButton target={{ kind: "reference", id, slug }} label="Save table for offline" />;
}
