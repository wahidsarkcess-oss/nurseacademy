"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { NOTIFICATION_PREF_KEYS, NOTIFICATION_PREF_LABELS, type NotificationPrefKey } from "@/lib/notification-prefs";
import { updateNotificationPrefsAction } from "@/server/actions/profile";

export function NotificationPrefsForm({ initial }: { initial: Record<string, boolean> }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [prefs, setPrefs] = useState<Record<NotificationPrefKey, boolean>>(
    () => Object.fromEntries(NOTIFICATION_PREF_KEYS.map((k) => [k, initial[k] !== false])) as Record<NotificationPrefKey, boolean>,
  );
  const [dirty, setDirty] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await updateNotificationPrefsAction(prefs);
          toast.show(res.ok ? (res.message ?? "Saved.") : res.error, res.ok ? "success" : "error");
          if (res.ok) setDirty(false);
        });
      }}
      className="space-y-1"
    >
      <fieldset>
        <legend className="sr-only">Notifications you receive</legend>
        {NOTIFICATION_PREF_KEYS.map((key) => (
          <label key={key} className="flex cursor-pointer items-start justify-between gap-4 rounded-xl px-1 py-3 hover:bg-slate-50">
            <span>
              <span className="block text-sm font-medium text-slate-800">{NOTIFICATION_PREF_LABELS[key].title}</span>
              <span className="block text-xs text-slate-500">{NOTIFICATION_PREF_LABELS[key].detail}</span>
            </span>
            <input
              type="checkbox"
              className="mt-1 size-5 shrink-0 accent-teal-600"
              checked={prefs[key]}
              onChange={(e) => {
                setPrefs((p) => ({ ...p, [key]: e.target.checked }));
                setDirty(true);
              }}
            />
          </label>
        ))}
      </fieldset>
      <div className="flex justify-end pt-2">
        <Button type="submit" loading={pending} disabled={!dirty}>
          Save notification settings
        </Button>
      </div>
    </form>
  );
}
