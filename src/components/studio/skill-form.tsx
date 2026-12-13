"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { slugify, type SkillInput } from "@/lib/validation/studio";
import { saveSkillAction } from "@/server/actions/library";
import { linesToList, PairListEditor, ReferencesEditor } from "./list-editors";

const EMPTY: SkillInput = {
  title: "", slug: "", category: "", subjectId: "", definition: "", purpose: "", indications: [], contraindications: [],
  equipment: [], preparation: [], steps: [], infectionPrevention: [], complications: [], documentation: "", evaluation: "",
  references: [], isFree: false, checklist: [],
};

const LISTS = [
  ["indications", "Indications"],
  ["contraindications", "Contraindications and cautions"],
  ["equipment", "Equipment"],
  ["preparation", "Preparation"],
  ["infectionPrevention", "Infection prevention"],
  ["complications", "Possible complications"],
] as const;
type ListKey = (typeof LISTS)[number][0];

/** Writes or edits a clinical skill, its steps with rationales, and its competency checklist. */
export function SkillForm({
  skillId,
  initial,
  subjects,
  isAdmin,
}: {
  skillId?: string;
  initial?: SkillInput;
  subjects: { id: string; title: string }[];
  isAdmin: boolean;
}) {
  const start0 = initial ?? { ...EMPTY, subjectId: isAdmin ? "" : (subjects[0]?.id ?? "") };
  const [v, setV] = useState<SkillInput>(start0);
  const [lists, setLists] = useState<Record<ListKey, string>>(
    Object.fromEntries(LISTS.map(([k]) => [k, start0[k].join("\n")])) as Record<ListKey, string>,
  );
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const { show } = useToast();

  function set<K extends keyof SkillInput>(key: K, value: SkillInput[K]) {
    setV((prev) => ({ ...prev, [key]: value }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError("");
    const skill: SkillInput = { ...v, ...(Object.fromEntries(LISTS.map(([k]) => [k, linesToList(lists[k])])) as Record<ListKey, string[]>) };
    start(async () => {
      const res = await saveSkillAction({ skillId: skillId ?? null, skill });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        return;
      }
      show(res.message ?? "Saved.", "success");
      if (!skillId && res.data?.id) router.push(`/studio/skills/${res.data.id}`);
      else router.refresh();
    });
  }

  const checklist = v.checklist;
  function updateItem(i: number, patch: Partial<SkillInput["checklist"][number]>) {
    set("checklist", checklist.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Title" htmlFor="skill-title" error={errors.title}>
          <Input
            id="skill-title"
            value={v.title}
            maxLength={160}
            onChange={(e) => {
              set("title", e.target.value);
              if (!slugTouched) set("slug", slugify(e.target.value));
            }}
          />
        </Field>
        <Field label="Web address" htmlFor="skill-slug" error={errors.slug} hint={`Students open it at /skills/${v.slug || "…"}`}>
          <Input id="skill-slug" value={v.slug} maxLength={80} onChange={(e) => { setSlugTouched(true); set("slug", e.target.value); }} />
        </Field>
        <Field label="Category" htmlFor="skill-category" error={errors.category} hint="For example: Vital signs, Medication administration.">
          <Input id="skill-category" value={v.category} maxLength={80} onChange={(e) => set("category", e.target.value)} />
        </Field>
        <Field label="Subject" htmlFor="skill-subject" error={errors.subjectId} hint={isAdmin ? "Educators who manage this subject can edit the skill." : "You can add skills to the subjects you manage."}>
          <Select id="skill-subject" value={v.subjectId} onChange={(e) => set("subjectId", e.target.value)}>
            {isAdmin ? <option value="">No subject (administrators only)</option> : null}
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Definition" htmlFor="skill-definition" error={errors.definition}>
        <Textarea id="skill-definition" rows={3} value={v.definition} maxLength={4000} onChange={(e) => set("definition", e.target.value)} />
      </Field>
      <Field label="Purpose" htmlFor="skill-purpose" error={errors.purpose}>
        <Textarea id="skill-purpose" rows={3} value={v.purpose} maxLength={4000} onChange={(e) => set("purpose", e.target.value)} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        {LISTS.map(([key, label]) => (
          <Field key={key} label={label} htmlFor={`skill-${key}`} error={errors[key]} hint="One item per line.">
            <Textarea id={`skill-${key}`} rows={4} value={lists[key]} onChange={(e) => setLists((prev) => ({ ...prev, [key]: e.target.value }))} />
          </Field>
        ))}
      </div>
      <PairListEditor
        idPrefix="skill-step"
        legend="Procedure steps, in order, each with its rationale"
        items={v.steps}
        onChange={(steps) => set("steps", steps.map((s) => ({ step: s.step, rationale: s.rationale })))}
        first={{ key: "step", label: "Step", max: 1000 }}
        second={{ key: "rationale", label: "Rationale", max: 2000 }}
        addLabel="Add step"
        max={60}
      />
      {errors.steps ? <p className="text-sm text-red-700">Every step needs some text.</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Documentation" htmlFor="skill-documentation" error={errors.documentation}>
          <Textarea id="skill-documentation" rows={3} value={v.documentation} maxLength={4000} onChange={(e) => set("documentation", e.target.value)} />
        </Field>
        <Field label="Evaluation" htmlFor="skill-evaluation" error={errors.evaluation}>
          <Textarea id="skill-evaluation" rows={3} value={v.evaluation} maxLength={4000} onChange={(e) => set("evaluation", e.target.value)} />
        </Field>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-slate-700">Competency checklist</legend>
        <p className="text-xs text-slate-500">
          Students tick these off as they practise. Items you keep stay ticked for them; removed items drop off their checklist.
        </p>
        {errors.checklist ? <p className="text-sm text-red-700">{errors.checklist}</p> : null}
        {checklist.map((c, i) => (
          <div key={c.id ?? `new-${i}`} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_auto_auto] sm:items-center">
            <div>
              <label htmlFor={`skill-check-${i}`} className="sr-only">Checklist item {i + 1}</label>
              <Input id={`skill-check-${i}`} value={c.text} maxLength={500} placeholder="What the student must do" onChange={(e) => updateItem(i, { text: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={c.critical} onChange={(e) => updateItem(i, { critical: e.target.checked })} />
              Critical
            </label>
            <Button variant="ghost" size="sm" aria-label={`Remove checklist item ${i + 1}`} icon={<Trash2 className="size-4" />} onClick={() => set("checklist", checklist.filter((_, j) => j !== i))} />
          </div>
        ))}
        {checklist.length < 60 ? (
          <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} onClick={() => set("checklist", [...checklist, { text: "", critical: false }])}>
            Add checklist item
          </Button>
        ) : null}
      </fieldset>

      {isAdmin ? (
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-1" checked={v.isFree} onChange={(e) => set("isFree", e.target.checked)} />
          <span>Included in the free plan.</span>
        </label>
      ) : null}
      <ReferencesEditor idPrefix="skill-ref" items={v.references} onChange={(r) => set("references", r)} error={errors.references} />
      <Button type="submit" loading={pending}>{skillId ? "Save skill" : "Create skill"}</Button>
    </form>
  );
}
