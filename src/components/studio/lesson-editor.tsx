"use client";

import type { Editor } from "@tiptap/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import type { ContentStatus, LessonInput } from "@/lib/validation/studio";
import { slugify } from "@/lib/validation/studio";
import { deleteLessonAction, saveLessonAction, setLessonStatusAction } from "@/server/actions/studio";
import type { StudioMaterial } from "@/server/services/studio";
import { PairListEditor, ReferencesEditor } from "./list-editors";
import { MaterialsPanel } from "./materials-panel";
import { RichTextEditor } from "./rich-text-editor";
import { StatusControl } from "./status-control";

type Role = "educator" | "admin";

export function LessonEditor({
  lessonId,
  subjectId,
  initial,
  version: initialVersion,
  status,
  role,
  modules,
  materials,
  uploadsEnabled,
}: {
  lessonId: string;
  subjectId: string;
  initial: LessonInput;
  version: number;
  status: ContentStatus;
  role: Role;
  modules: { id: string; title: string }[];
  materials: StudioMaterial[];
  uploadsEnabled: boolean;
}) {
  const router = useRouter();
  const { show } = useToast();
  const [v, setV] = useState<LessonInput>(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [version, setVersion] = useState(initialVersion);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [deleting, setDeleting] = useState(false);
  const dirty = useMemo(() => JSON.stringify(v) !== saved, [v, saved]);
  const onReady = useCallback((e: Editor) => setEditor(e), []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function set<K extends keyof LessonInput>(key: K, value: LessonInput[K]) {
    setV((prev) => ({ ...prev, [key]: value }));
  }

  function save(e?: React.FormEvent) {
    e?.preventDefault();
    setErrors({});
    setFormError("");
    const lesson = v;
    start(async () => {
      const res = await saveLessonAction({ lessonId, version, lesson });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        return;
      }
      if (res.data) setVersion(res.data.version);
      setSaved(JSON.stringify(lesson));
      show(res.message ?? "Saved.", "success");
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
      <form onSubmit={save} className="space-y-6" noValidate>
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Card>
          <CardHeader title="Lesson details" />
          <CardBody className="grid gap-4 md:grid-cols-2">
            <Field label="Title" htmlFor="lesson-title" error={errors.title}>
              <Input id="lesson-title" value={v.title} maxLength={200} invalid={!!errors.title} onChange={(e) => set("title", e.target.value)} />
            </Field>
            <Field label="Web address" htmlFor="lesson-slug" error={errors.slug} hint="Changing it breaks links students have saved.">
              <div className="flex gap-2">
                <Input id="lesson-slug" value={v.slug} maxLength={80} invalid={!!errors.slug} onChange={(e) => set("slug", e.target.value)} />
                <Button size="sm" variant="ghost" onClick={() => set("slug", slugify(v.title))}>From title</Button>
              </div>
            </Field>
            <Field label="Module" htmlFor="lesson-module" error={errors.moduleId}>
              <Select id="lesson-module" value={v.moduleId} onChange={(e) => set("moduleId", e.target.value)}>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>{m.title}</option>
                ))}
              </Select>
            </Field>
            <Field label="Reading time (minutes)" htmlFor="lesson-minutes" error={errors.estimatedMinutes}>
              <Input id="lesson-minutes" type="number" min={1} max={600} value={v.estimatedMinutes} invalid={!!errors.estimatedMinutes} onChange={(e) => set("estimatedMinutes", Number(e.target.value))} />
            </Field>
            <div className="md:col-span-2">
              <Field label="Summary" htmlFor="lesson-summary" error={errors.summary} hint="Shown in the lesson list and search results.">
                <Textarea id="lesson-summary" rows={2} value={v.summary} maxLength={600} onChange={(e) => set("summary", e.target.value)} />
              </Field>
            </div>
            <label className="flex items-start gap-2 text-sm md:col-span-2">
              <input type="checkbox" className="mt-1" checked={v.isFree} disabled={role !== "admin"} onChange={(e) => set("isFree", e.target.checked)} />
              <span>
                Free plan lesson
                <span className="block text-xs text-slate-500">
                  {role === "admin" ? "Students on the free plan can read it." : "Only administrators can change which plan a lesson belongs to."}
                </span>
              </span>
            </label>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Lesson text" description="Headings, lists, tables, links and lesson images. Use the files panel to add pictures." />
          <CardBody>
            <span id="lesson-body-label" className="sr-only">Lesson text</span>
            {errors.contentHtml ? <p className="mb-2 text-sm text-red-700">{errors.contentHtml}</p> : null}
            <RichTextEditor id="lesson-body" labelledBy="lesson-body-label" value={initial.contentHtml} invalid={!!errors.contentHtml} onChange={(html) => set("contentHtml", html)} onReady={onReady} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Study sections" description="Optional. Each shows as its own section in the lesson." />
          <CardBody className="space-y-6">
            {errors.keyDefinitions ? <p className="text-sm text-red-700">Key definitions: fill in both fields on every row, or remove empty rows.</p> : null}
            <PairListEditor idPrefix="def" legend="Key definitions" items={v.keyDefinitions} onChange={(items) => set("keyDefinitions", items)} first={{ key: "term", label: "Term", max: 200 }} second={{ key: "definition", label: "Definition", max: 2000 }} addLabel="Add definition" max={60} />
            {errors.concepts ? <p className="text-sm text-red-700">Key concepts: fill in both fields on every row, or remove empty rows.</p> : null}
            <PairListEditor idPrefix="concept" legend="Key concepts" items={v.concepts} onChange={(items) => set("concepts", items)} first={{ key: "title", label: "Concept", max: 200 }} second={{ key: "body", label: "Explanation", max: 4000 }} addLabel="Add concept" max={40} />
            {errors.theories ? <p className="text-sm text-red-700">Nursing theories: fill in both fields on every row, or remove empty rows.</p> : null}
            <PairListEditor idPrefix="theory" legend="Nursing theories" items={v.theories} onChange={(items) => set("theories", items)} first={{ key: "name", label: "Theory", max: 200 }} second={{ key: "summary", label: "How it applies", max: 4000 }} addLabel="Add theory" max={20} />
            <Field label="Clinical applications" htmlFor="lesson-clinical" error={errors.clinicalApplications}>
              <Textarea id="lesson-clinical" rows={4} value={v.clinicalApplications} maxLength={10000} onChange={(e) => set("clinicalApplications", e.target.value)} />
            </Field>
            <Field label="Revision notes" htmlFor="lesson-revision" error={errors.revisionNotes}>
              <Textarea id="lesson-revision" rows={4} value={v.revisionNotes} maxLength={10000} onChange={(e) => set("revisionNotes", e.target.value)} />
            </Field>
            <ReferencesEditor idPrefix="lesson-ref" items={v.references} onChange={(r) => set("references", r)} error={errors.references ? "Each reference needs a title, and any link must start with https://." : undefined} />
          </CardBody>
        </Card>

        <div className="sticky bottom-0 z-10 -mx-2 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white/95 px-2 py-3 backdrop-blur">
          <Button type="submit" loading={pending} disabled={!dirty}>Save lesson</Button>
          <span className="text-sm text-slate-600" role="status">{dirty ? "You have unsaved changes." : "All changes saved."}</span>
        </div>
      </form>

      <div className="space-y-6">
        <Card>
          <CardHeader title="Status" />
          <CardBody>
            {dirty ? <p className="mb-3 text-xs text-amber-800">Save your changes first, so the version students see is the one you checked.</p> : null}
            <StatusControl id={lessonId} label="Lesson status" status={status} role={role} thing="lesson" action={(next) => setLessonStatusAction({ lessonId, status: next })} />
          </CardBody>
        </Card>
        <MaterialsPanel lessonId={lessonId} materials={materials} uploadsEnabled={uploadsEnabled} editor={editor} />
        <Card>
          <CardHeader title="Delete" />
          <CardBody>
            <p className="mb-3 text-sm text-slate-600">If students have already studied this lesson, it can&apos;t be deleted. Archive it instead.</p>
            <Button variant="danger" onClick={() => setDeleting(true)}>Delete lesson</Button>
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={deleting}
        busy={pending}
        title={`Delete ${v.title || "this lesson"}?`}
        description="The lesson and its files are removed for good. This can't be undone."
        confirmLabel="Delete lesson"
        onCancel={() => setDeleting(false)}
        onConfirm={() =>
          start(async () => {
            const res = await deleteLessonAction({ lessonId });
            setDeleting(false);
            if (res.ok) {
              setSaved(JSON.stringify(v));
              show(res.message ?? "Deleted.", "success");
              router.push(`/studio/subjects/${subjectId}`);
            } else show(res.error, "error");
          })
        }
      />
    </div>
  );
}
