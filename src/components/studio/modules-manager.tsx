"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import {
  createLessonAction,
  createModuleAction,
  deleteLessonAction,
  deleteModuleAction,
  moveLessonAction,
  moveModuleAction,
  setModuleStatusAction,
  updateModuleAction,
} from "@/server/actions/studio";
import type { StudioModule } from "@/server/services/studio";
import { StatusBadge } from "./status-badge";
import { StatusControl } from "./status-control";

type Role = "educator" | "admin";
type Pending = { title: string; description: string; label: string; run: () => Promise<ActionResult<unknown>> } | null;

export function ModulesManager({ subjectId, modules, role }: { subjectId: string; modules: StudioModule[]; role: Role }) {
  const router = useRouter();
  const { show } = useToast();
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState<Pending>(null);

  function run(fn: () => Promise<ActionResult<unknown>>, after?: (res: ActionResult<unknown>) => void) {
    start(async () => {
      const res = await fn();
      setConfirm(null);
      if (res.ok) {
        if (res.message) show(res.message, "success");
        after?.(res);
        router.refresh();
      } else show(res.error, "error");
    });
  }

  return (
    <div className="space-y-4">
      {modules.length === 0 ? (
        <EmptyState title="No modules yet" description="Add a module, then add lessons to it." />
      ) : (
        <ol className="space-y-4">
          {modules.map((m, i) => (
            <ModuleBlock
              key={m.id}
              module={m}
              role={role}
              first={i === 0}
              last={i === modules.length - 1}
              busy={busy}
              run={run}
              askConfirm={setConfirm}
            />
          ))}
        </ol>
      )}
      <NewModuleForm subjectId={subjectId} busy={busy} run={run} />
      <ConfirmDialog
        open={confirm !== null}
        busy={busy}
        title={confirm?.title ?? ""}
        description={confirm?.description ?? ""}
        confirmLabel={confirm?.label ?? "Delete"}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const c = confirm;
          if (!c) return;
          run(c.run);
        }}
      />
    </div>
  );
}

function ModuleBlock({
  module: m,
  role,
  first,
  last,
  busy,
  run,
  askConfirm,
}: {
  module: StudioModule;
  role: Role;
  first: boolean;
  last: boolean;
  busy: boolean;
  run: (fn: () => Promise<ActionResult<unknown>>, after?: (res: ActionResult<unknown>) => void) => void;
  askConfirm: (p: Pending) => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(m.title);
  const [description, setDescription] = useState(m.description);
  const [lessonTitle, setLessonTitle] = useState("");

  return (
    <li className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-900">{m.title}</h3>
          <div className="mt-1 flex items-center gap-2">
            <StatusBadge status={m.status} />
            <span className="text-xs text-slate-500">{m.lessons.length === 1 ? "1 lesson" : `${m.lessons.length} lessons`}</span>
          </div>
          {m.description ? <p className="mt-2 text-sm text-slate-600">{m.description}</p> : null}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="ghost" icon={<ArrowUp className="size-4" />} disabled={first || busy} onClick={() => run(() => moveModuleAction({ moduleId: m.id, direction: "up" }))} aria-label={`Move ${m.title} up`} />
          <Button size="sm" variant="ghost" icon={<ArrowDown className="size-4" />} disabled={last || busy} onClick={() => run(() => moveModuleAction({ moduleId: m.id, direction: "down" }))} aria-label={`Move ${m.title} down`} />
          <Button size="sm" variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing((v) => !v)}>
            {editing ? "Close" : "Edit"}
          </Button>
          {m.lessons.length === 0 ? (
            <Button
              size="sm"
              variant="danger"
              icon={<Trash2 className="size-4" />}
              disabled={busy}
              onClick={() =>
                askConfirm({
                  title: `Delete the module "${m.title}"?`,
                  description: "It has no lessons. This can't be undone.",
                  label: "Delete module",
                  run: () => deleteModuleAction({ moduleId: m.id }),
                })
              }
            >
              Delete
            </Button>
          ) : null}
        </div>
      </div>

      {editing ? (
        <div className="mt-4 grid gap-4 rounded-lg bg-slate-50 p-4">
          <Field label="Module title" htmlFor={`mt-${m.id}`}>
            <Input id={`mt-${m.id}`} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Description" htmlFor={`md-${m.id}`} hint="Optional. Shown to students above the lessons.">
            <Textarea id={`md-${m.id}`} rows={2} value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <div>
            <Button size="sm" loading={busy} onClick={() => run(() => updateModuleAction({ moduleId: m.id, module: { title, description } }), () => setEditing(false))}>
              Save module
            </Button>
          </div>
          <StatusControl id={m.id} label="Module status" status={m.status} role={role} thing="module" action={(next) => setModuleStatusAction({ moduleId: m.id, status: next })} />
        </div>
      ) : null}

      {m.lessons.length > 0 ? (
        <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-100">
          {m.lessons.map((l, j) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Link href={`/studio/lessons/${l.id}`} className="font-medium text-teal-800 underline-offset-2 hover:underline">
                  {l.title}
                </Link>
                <StatusBadge status={l.status} />
                {l.isFree ? <Badge tone="green">Free plan</Badge> : null}
                {l.isSample ? <SampleBadge /> : null}
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" icon={<ArrowUp className="size-4" />} disabled={j === 0 || busy} onClick={() => run(() => moveLessonAction({ lessonId: l.id, direction: "up" }))} aria-label={`Move ${l.title} up`} />
                <Button size="sm" variant="ghost" icon={<ArrowDown className="size-4" />} disabled={j === m.lessons.length - 1 || busy} onClick={() => run(() => moveLessonAction({ lessonId: l.id, direction: "down" }))} aria-label={`Move ${l.title} down`} />
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 className="size-4" />}
                  disabled={busy}
                  aria-label={`Delete ${l.title}`}
                  onClick={() =>
                    askConfirm({
                      title: `Delete the lesson "${l.title}"?`,
                      description: "The lesson and its files are removed for good. If students have already studied it, it can't be deleted; archive it instead.",
                      label: "Delete lesson",
                      run: () => deleteLessonAction({ lessonId: l.id }),
                    })
                  }
                />
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => createLessonAction({ moduleId: m.id, title: lessonTitle }),
            (res) => {
              setLessonTitle("");
              const data = res.ok ? (res.data as { id: string } | undefined) : undefined;
              if (data?.id) router.push(`/studio/lessons/${data.id}`);
            },
          );
        }}
      >
        <div className="min-w-56 flex-1">
          <Field label="New lesson title" htmlFor={`nl-${m.id}`}>
            <Input id={`nl-${m.id}`} value={lessonTitle} maxLength={200} onChange={(e) => setLessonTitle(e.target.value)} />
          </Field>
        </div>
        <Button type="submit" size="sm" variant="secondary" icon={<Plus className="size-4" />} disabled={lessonTitle.trim().length < 2 || busy}>
          Add lesson
        </Button>
      </form>
    </li>
  );
}

function NewModuleForm({
  subjectId,
  busy,
  run,
}: {
  subjectId: string;
  busy: boolean;
  run: (fn: () => Promise<ActionResult<unknown>>, after?: (res: ActionResult<unknown>) => void) => void;
}) {
  const [title, setTitle] = useState("");
  return (
    <form
      className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createModuleAction({ subjectId, module: { title, description: "" } }), () => setTitle(""));
      }}
    >
      <div className="min-w-56 flex-1">
        <Field label="New module title" htmlFor="new-module">
          <Input id="new-module" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      </div>
      <Button type="submit" size="sm" icon={<Plus className="size-4" />} disabled={title.trim().length < 2 || busy}>
        Add module
      </Button>
    </form>
  );
}
