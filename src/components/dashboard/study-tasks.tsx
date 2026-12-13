"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { addStudyTaskAction, completeStudyTaskAction, deleteStudyTaskAction } from "@/server/actions/study-tasks";

type Task = { id: string; title: string; dueOn: string | null; subjectTitle: string | null; overdue: boolean };

const schema = z.object({
  title: z.string().trim().min(1, "Describe the task.").max(200),
  subjectId: z.string(),
  dueOn: z.string(),
});
type FormValues = z.infer<typeof schema>;

function formatDue(day: string) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

export function StudyTasks({ tasks, subjects, today }: { tasks: Task[]; subjects: { id: string; title: string }[]; today: string }) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { title: "", subjectId: "", dueOn: today } });

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const res = await addStudyTaskAction(values);
      if (res.ok) {
        toast.show(res.message ?? "Task added.");
        form.reset({ title: "", subjectId: "", dueOn: today });
        setAdding(false);
      } else {
        toast.show(res.error, "error");
        if (res.fieldErrors?.title) form.setError("title", { message: res.fieldErrors.title });
      }
    }),
  );

  const run = (id: string, fn: (id: string) => Promise<{ ok: boolean; message?: string; error?: string }>) => {
    setBusyId(id);
    startTransition(async () => {
      const res = await fn(id);
      setBusyId(null);
      setConfirmId(null);
      toast.show(res.ok ? (res.message ?? "Done.") : (res.error ?? "That did not work."), res.ok ? "success" : "error");
    });
  };

  return (
    <div className="space-y-3">
      {tasks.length === 0 && !adding ? (
        <EmptyState title="No study tasks planned" description="Plan what you will study next so it is ready when you sit down." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2.5">
              <button
                type="button"
                onClick={() => run(t.id, completeStudyTaskAction)}
                disabled={busyId === t.id}
                className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-slate-300 text-transparent hover:border-teal-500 hover:text-teal-500 disabled:opacity-50"
                aria-label={`Mark "${t.title}" as done`}
              >
                <Check className="size-3.5" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{t.title}</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  {t.dueOn ? <Badge tone={t.overdue ? "red" : t.dueOn === today ? "amber" : "slate"}>{t.overdue ? "Overdue · " : t.dueOn === today ? "Today · " : ""}{formatDue(t.dueOn)}</Badge> : null}
                  {t.subjectTitle ? <span className="truncate">{t.subjectTitle}</span> : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmId(t.id)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                aria-label={`Delete "${t.title}"`}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form onSubmit={onSubmit} className="space-y-2 rounded-xl bg-slate-50 p-3" noValidate>
          <label htmlFor="task-title" className="sr-only">Task</label>
          <Input id="task-title" placeholder="For example: revise the cardiac cycle" autoFocus invalid={!!form.formState.errors.title} {...form.register("title")} />
          {form.formState.errors.title ? <p className="text-xs text-red-600">{form.formState.errors.title.message}</p> : null}
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor="task-subject" className="sr-only">Subject</label>
              <Select id="task-subject" {...form.register("subjectId")}>
                <option value="">No subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.title}</option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="task-due" className="sr-only">Due date</label>
              <Input id="task-due" type="date" {...form.register("dueOn")} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>Cancel</Button>
            <Button type="submit" size="sm" variant="accent" loading={pending && !busyId}>Add task</Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" size="sm" icon={<Plus className="size-4" aria-hidden />} onClick={() => setAdding(true)}>
          Add a study task
        </Button>
      )}

      <ConfirmDialog
        open={confirmId !== null}
        title="Delete this study task?"
        description="The task will be removed from your plan. This cannot be undone."
        confirmLabel="Delete task"
        busy={pending && busyId !== null}
        onCancel={() => setConfirmId(null)}
        onConfirm={() => confirmId && run(confirmId, deleteStudyTaskAction)}
      />
    </div>
  );
}
