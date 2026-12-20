"use client";

import { CloudOff, RefreshCw } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  clearOtherAccounts,
  deleteDeck,
  deleteLesson,
  deleteReference,
  listDecks,
  listLessons,
  listReferences,
  listQueue,
  offlineSupported,
  offlineUserId,
  rememberOfflineUser,
  saveDeck,
  saveLesson,
  saveReference,
  syncQueue,
} from "@/lib/offline/store";
import type { OfflineDeck, OfflineLesson, OfflineReference } from "@/lib/offline/types";

type OfflineState = {
  userId: string;
  supported: boolean;
  online: boolean;
  pending: number;
  syncing: boolean;
  /** Bumps whenever saved items change, so buttons can re-read their state. */
  version: number;
  syncNow: () => Promise<void>;
  changed: () => void;
};

const OfflineContext = createContext<OfflineState | null>(null);

export function useOffline(): OfflineState | null {
  return useContext(OfflineContext);
}

const REFRESH_KEY = "na-offline-refreshed";
const REFRESH_EVERY_MS = 12 * 60 * 60 * 1000;

/**
 * Re-downloads every saved lesson, deck and reference table, so offline copies stay current and anything
 * the person can no longer open (for example after a plan ends) is removed from the device.
 */
async function refreshSavedCopies(userId: string): Promise<void> {
  const now = new Date().toISOString();
  for (const lesson of await listLessons(userId)) {
    const res = await fetch(`/api/offline/lesson?subject=${encodeURIComponent(lesson.subject.slug)}&lesson=${encodeURIComponent(lesson.slug)}`, { credentials: "same-origin" });
    if (res.status === 401) return;
    if (res.status === 403 || res.status === 404) await deleteLesson(userId, lesson.id);
    else if (res.ok) {
      const body = (await res.json()) as { lesson: OfflineLesson };
      await saveLesson(userId, { ...body.lesson, savedAt: now, completedOffline: lesson.completedOffline });
    }
  }
  for (const deck of await listDecks(userId)) {
    const res = await fetch(`/api/offline/deck?id=${encodeURIComponent(deck.id)}`, { credentials: "same-origin" });
    if (res.status === 401) return;
    if (res.status === 403 || res.status === 404) await deleteDeck(userId, deck.id);
    else if (res.ok) {
      const body = (await res.json()) as { deck: OfflineDeck };
      await saveDeck(userId, { ...body.deck, savedAt: now });
    }
  }
  for (const reference of await listReferences(userId)) {
    const res = await fetch(`/api/offline/reference?slug=${encodeURIComponent(reference.slug)}`, { credentials: "same-origin" });
    if (res.status === 401) return;
    if (res.status === 403 || res.status === 404) await deleteReference(userId, reference.id);
    else if (res.ok) {
      const body = (await res.json()) as { reference: OfflineReference };
      await saveReference(userId, { ...body.reference, savedAt: now });
    }
  }
}

export function OfflineProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const router = useRouter();
  const [supported, setSupported] = useState(false);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [version, setVersion] = useState(0);
  const busy = useRef(false);

  const countPending = useCallback(async () => {
    if (!offlineSupported()) return;
    setPending((await listQueue(userId)).length);
  }, [userId]);

  const syncNow = useCallback(async () => {
    if (!offlineSupported() || busy.current || !navigator.onLine) return;
    busy.current = true;
    setSyncing(true);
    try {
      const result = await syncQueue(userId);
      setPending(result.remaining);
      if (result.sent > 0) {
        setVersion((v) => v + 1);
        router.refresh();
      }
    } finally {
      busy.current = false;
      setSyncing(false);
    }
  }, [userId, router]);

  const changed = useCallback(() => {
    setVersion((v) => v + 1);
    void countPending();
  }, [countPending]);

  useEffect(() => {
    if (!offlineSupported()) return;
    let cancelled = false;
    (async () => {
      // Offline copies on this device belong to one account at a time.
      if (offlineUserId() !== userId) {
        await clearOtherAccounts(userId);
        rememberOfflineUser(userId);
        try {
          localStorage.removeItem(REFRESH_KEY);
        } catch {
          /* ignore */
        }
      }
      if (cancelled) return;
      setSupported(true);
      setOnline(navigator.onLine);
      await countPending();
      if (!navigator.onLine) return;
      await syncNow();
      let last = 0;
      try {
        last = Number(localStorage.getItem(REFRESH_KEY) ?? 0);
      } catch {
        /* ignore */
      }
      if (Date.now() - last > REFRESH_EVERY_MS) {
        await refreshSavedCopies(userId).catch(() => undefined);
        try {
          localStorage.setItem(REFRESH_KEY, String(Date.now()));
        } catch {
          /* ignore */
        }
        if (!cancelled) setVersion((v) => v + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, countPending, syncNow]);

  useEffect(() => {
    const up = () => {
      setOnline(true);
      void syncNow();
    };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, [syncNow]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(async (reg) => {
        await navigator.serviceWorker.ready;
        // After a new release, fetch the offline page and its files again.
        if (navigator.onLine) (reg.active ?? reg.waiting ?? reg.installing)?.postMessage("refresh-shell");
      })
      .catch(() => undefined);
  }, []);

  return (
    <OfflineContext.Provider value={{ userId, supported, online, pending, syncing, version, syncNow, changed }}>
      {children}
    </OfflineContext.Provider>
  );
}

/** A banner shown while the device is offline, or while offline work is waiting to be sent. */
export function OfflineStatusBar() {
  const offline = useOffline();
  if (!offline?.supported) return null;
  if (!offline.online) {
    return (
      <div role="status" className="no-print flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
        <CloudOff className="size-4" aria-hidden />
        <span>
          You&apos;re offline. Pages you haven&apos;t saved won&apos;t open until you reconnect.
          {offline.pending > 0 ? ` ${offline.pending} offline ${offline.pending === 1 ? "change is" : "changes are"} waiting to be sent.` : ""}
        </span>
        <Link href="/offline" className="font-semibold underline">
          Open saved lessons and decks
        </Link>
      </div>
    );
  }
  if (offline.pending > 0) {
    return (
      <div role="status" className="no-print flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-teal-50 px-4 py-2 text-center text-sm text-teal-900">
        <RefreshCw className={offline.syncing ? "size-4 animate-spin" : "size-4"} aria-hidden />
        <span>
          {offline.syncing
            ? "Sending the work you did offline…"
            : `${offline.pending} offline ${offline.pending === 1 ? "change hasn't" : "changes haven't"} been sent yet.`}
        </span>
        {!offline.syncing ? (
          <button type="button" onClick={() => void offline.syncNow()} className="font-semibold underline">
            Send now
          </button>
        ) : null}
      </div>
    );
  }
  return null;
}
