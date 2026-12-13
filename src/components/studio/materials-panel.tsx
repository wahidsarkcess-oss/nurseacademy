"use client";

import type { Editor } from "@tiptap/react";
import { Download, ImagePlus, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { MATERIAL_ACCEPT, MATERIAL_TYPES, MAX_MATERIAL_BYTES, type MaterialMime } from "@/lib/files/detect";
import { removeMaterialAction, uploadMaterialAction } from "@/server/actions/studio";
import type { StudioMaterial } from "@/server/services/studio";

function size(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Upload, list and remove a lesson's files, and put an uploaded image into the lesson text. */
export function MaterialsPanel({ lessonId, materials, uploadsEnabled, editor }: { lessonId: string; materials: StudioMaterial[]; uploadsEnabled: boolean; editor: Editor | null }) {
  const router = useRouter();
  const { show } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [removing, setRemoving] = useState<StudioMaterial | null>(null);

  function upload(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const file = fileRef.current?.files?.[0];
    if (!file) return setError("Choose a file first.");
    if (file.size > MAX_MATERIAL_BYTES) return setError("Files can be up to 10 MB.");
    const data = new FormData();
    data.set("lessonId", lessonId);
    data.set("title", title);
    data.set("file", file);
    start(async () => {
      const res = await uploadMaterialAction(data);
      if (!res.ok) return setError(res.error);
      show(res.message ?? "Uploaded.", "success");
      setTitle("");
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader title="Lesson files" description="Students who can read the lesson can open these. PDF, images, Word or PowerPoint, up to 10 MB each." />
      <CardBody className="space-y-4">
        {materials.length > 0 ? (
          <ul className="space-y-2">
            {materials.map((m) => {
              const type = MATERIAL_TYPES[m.mimeType as MaterialMime];
              const isImage = m.mimeType.startsWith("image/");
              return (
                <li key={m.id} className="rounded-lg border border-slate-200 p-2 text-sm">
                  <p className="font-medium text-slate-800">{m.title}</p>
                  <p className="text-xs text-slate-500">{type?.label ?? "File"} · {size(m.sizeBytes)}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <a href={`/materials/${m.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50">
                      <Download className="size-3.5" aria-hidden /> Open
                    </a>
                    {isImage ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<ImagePlus className="size-3.5" />}
                        disabled={!editor}
                        onClick={() => {
                          editor?.chain().focus().setImage({ src: `/materials/${m.id}`, alt: m.title }).run();
                          show("Image added to the lesson text. Save the lesson to keep it.", "info");
                        }}
                      >
                        Put in lesson
                      </Button>
                    ) : null}
                    <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => setRemoving(m)} aria-label={`Remove ${m.title}`}>
                      Remove
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No files yet.</p>
        )}

        {uploadsEnabled ? (
          <form onSubmit={upload} className="space-y-3 border-t border-slate-100 pt-4">
            <Field label="File" htmlFor="material-file" error={error}>
              <input id="material-file" ref={fileRef} type="file" accept={MATERIAL_ACCEPT} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5" />
            </Field>
            <Field label="Title (optional)" htmlFor="material-title" hint="Defaults to the file name.">
              <Input id="material-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Button type="submit" size="sm" loading={pending} icon={<Upload className="size-4" />}>Upload</Button>
          </form>
        ) : (
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
            File uploads are switched off on this server. An administrator turns them on by setting up file storage, as the README explains.
          </p>
        )}
      </CardBody>

      <ConfirmDialog
        open={removing !== null}
        busy={pending}
        title={`Remove ${removing?.title ?? "this file"}?`}
        description="Students lose access to it at once. If the lesson text shows this image, remove it from the text too. This can't be undone."
        confirmLabel="Remove file"
        onCancel={() => setRemoving(null)}
        onConfirm={() =>
          start(async () => {
            const target = removing;
            if (!target) return;
            const res = await removeMaterialAction({ materialId: target.id });
            setRemoving(null);
            if (res.ok) {
              show(res.message ?? "Removed.", "success");
              router.refresh();
            } else show(res.error, "error");
          })
        }
      />
    </Card>
  );
}
