"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { clearAllOfflineData, listQueue, offlineSupported, syncQueue } from "@/lib/offline/store";
import { signOutAction } from "@/server/actions/auth";
import { useOffline } from "./offline-provider";

/**
 * Signs out after removing this account's offline copies from the device, so the next
 * person to use it cannot read them. Offline work is sent first when there is a connection.
 */
export function SignOutButton() {
  const offline = useOffline();
  const [confirm, setConfirm] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  async function finish() {
    setBusy(true);
    try {
      await clearAllOfflineData();
    } catch {
      /* sign out anyway */
    }
    await signOutAction();
  }

  async function start() {
    if (busy) return;
    if (offlineSupported() && offline?.userId) {
      setBusy(true);
      try {
        if (navigator.onLine) await syncQueue(offline.userId).catch(() => undefined);
        const left = (await listQueue(offline.userId)).length;
        if (left > 0) {
          setBusy(false);
          setConfirm(left);
          return;
        }
      } catch {
        /* nothing stored */
      }
    }
    await finish();
  }

  return (
    <>
      <button
        role="menuitem"
        type="button"
        onClick={() => void start()}
        disabled={busy}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-60"
      >
        <LogOut className="size-4" aria-hidden /> {busy ? "Signing out…" : "Sign out"}
      </button>
      <ConfirmDialog
        open={confirm !== null}
        title="Sign out and lose offline work?"
        description={`${confirm} ${confirm === 1 ? "change" : "changes"} you made offline couldn't be sent yet. Signing out removes ${confirm === 1 ? "it" : "them"} from this device. To keep ${confirm === 1 ? "it" : "them"}, reconnect and stay signed in until the banner says everything is sent.`}
        confirmLabel="Sign out anyway"
        tone="danger"
        busy={busy}
        onConfirm={() => void finish()}
        onCancel={() => setConfirm(null)}
      />
    </>
  );
}
