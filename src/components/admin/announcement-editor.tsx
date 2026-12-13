"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { ANNOUNCEMENT_AUDIENCES, AUDIENCE_LABELS, type AnnouncementInput } from "@/lib/validation/announcements";
import type { ContentStatus } from "@/lib/validation/studio";
import {
  deleteAnnouncementAction,
  publishAnnouncementAction,
  saveAnnouncementAction,
  withdrawAnnouncementAction,
} from "@/server/actions/announcements";

const EMPTY: AnnouncementInput = { title: "", body: "", audience: "all" };

/** Write, publish, withdraw or delete one announcement. Publishing for the first time notifies its audience. */
export function AnnouncementEditor({
  announcementId,
  initial,
  status,
  everPublished,
}: {
  announcementId?: string;
  initial?: AnnouncementInput;
  status?: ContentStatus;
  everPublished?: boolean;
}) {
  const [v, setV] = useState<AnnouncementInput>(initial ?? EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [confirm, setConfirm] = useState<null | "publish" | "withdraw" | "delete">(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();
  const dirty = !initial || v.title !== initial.title || v.body !== initial.body || v.audience !== initial.audience;

  function set<K extends keyof AnnouncementInput>(key: K, value: AnnouncementInput[K]) {
    setV((prev) => ({ ...prev, [key]: value }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError("");
    start(async () => {
      const res = await saveAnnouncementAction({ announcementId: announcementId ?? null, announcement: v });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        return;
      }
      show(res.message ?? "Saved.", "success");
      if (!announcementId && res.data?.id) router.push(`/admin/announcements/${res.data.id}`);
      else router.refresh();
    });
  }

  function act(kind: "publish" | "withdraw" | "delete") {
    if (!announcementId) return;
    start(async () => {
      const res =
        kind === "publish"
          ? await publishAnnouncementAction({ announcementId })
          : kind === "withdraw"
            ? await withdrawAnnouncementAction({ announcementId })
            : await deleteAnnouncementAction({ announcementId });
      setConfirm(null);
      if (!res.ok) return show(res.error, "error");
      show(res.message ?? "Done.", "success");
      if (kind === "delete") router.push("/admin/announcements");
      else router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Field label="Title" htmlFor="ann-title" error={errors.title}>
          <Input id="ann-title" value={v.title} maxLength={200} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Field label="Message" htmlFor="ann-body" error={errors.body} hint="Plain text. Line breaks are kept. The notification shows the first 300 characters.">
          <Textarea id="ann-body" rows={6} value={v.body} maxLength={5000} onChange={(e) => set("body", e.target.value)} />
        </Field>
        <Field label="Who sees it" htmlFor="ann-audience" error={errors.audience}>
          <Select id="ann-audience" value={v.audience} onChange={(e) => set("audience", e.target.value as AnnouncementInput["audience"])} className="w-56">
            {ANNOUNCEMENT_AUDIENCES.map((a) => <option key={a} value={a}>{AUDIENCE_LABELS[a]}</option>)}
          </Select>
        </Field>
        <Button type="submit" loading={pending} disabled={pending || !dirty}>{announcementId ? "Save changes" : "Save draft"}</Button>
      </form>

      {announcementId ? (
        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
          {status !== "published" ? (
            <Button disabled={pending || dirty} onClick={() => setConfirm("publish")}>Publish</Button>
          ) : (
            <Button variant="secondary" disabled={pending} onClick={() => setConfirm("withdraw")}>Withdraw</Button>
          )}
          <Button variant="danger" disabled={pending} onClick={() => setConfirm("delete")}>Delete</Button>
          {dirty && status !== "published" ? <p className="w-full text-xs text-slate-500">Save your changes before publishing.</p> : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        busy={pending}
        title={confirm === "publish" ? "Publish this announcement?" : confirm === "withdraw" ? "Withdraw this announcement?" : "Delete this announcement?"}
        description={
          confirm === "publish"
            ? everPublished
              ? "It shows again on Notifications pages. Nobody is notified a second time."
              : `It shows to ${AUDIENCE_LABELS[v.audience].toLowerCase()} and sends each of them a notification, unless they turned announcement notifications off. Notifications can't be unsent.`
            : confirm === "withdraw"
              ? "It stops showing on Notifications pages. Notifications already sent stay in people's lists."
              : "It is removed for good. Notifications already sent stay in people's lists. This can't be undone."
        }
        confirmLabel={confirm === "publish" ? "Publish" : confirm === "withdraw" ? "Withdraw" : "Delete"}
        tone={confirm === "publish" ? "primary" : "danger"}
        onCancel={() => setConfirm(null)}
        onConfirm={() => confirm && act(confirm)}
      />
    </div>
  );
}
