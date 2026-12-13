import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { StatusBadge } from "@/components/studio/status-badge";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Button, buttonClasses, LinkButton } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { CONTENT_STATUSES, QUESTION_TYPE_LABELS, QUESTION_TYPES, STATUS_LABELS, type ContentStatus, type QuestionTypeInput } from "@/lib/validation/studio";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { listManagedSubjects, listQuestions, QUESTIONS_PER_PAGE } from "@/server/services/studio";

export const metadata: Metadata = { title: "Question bank" };

function pick(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export default async function QuestionBankPage({ searchParams }: PageProps<"/studio/questions">) {
  await requireRole("educator", "admin");
  const sp = await searchParams;
  const query = pick(sp.q).slice(0, 100);
  const subjectParam = pick(sp.subject);
  const subjectId = /^[0-9a-f-]{36}$/.test(subjectParam) ? subjectParam : null;
  const statusParam = pick(sp.status);
  const status = (CONTENT_STATUSES as readonly string[]).includes(statusParam) ? (statusParam as ContentStatus) : null;
  const typeParam = pick(sp.type);
  const type = (QUESTION_TYPES as readonly string[]).includes(typeParam) ? (typeParam as QuestionTypeInput) : null;
  const page = Math.max(1, Number.parseInt(pick(sp.page), 10) || 1);

  const [{ questions, total }, subjects] = await asCurrentUser((sql) =>
    Promise.all([listQuestions(sql, { subjectId, status, type, query, page }), listManagedSubjects(sql)]),
  );
  const pages = Math.max(1, Math.ceil(total / QUESTIONS_PER_PAGE));
  const filtered = Boolean(query || subjectId || status || type);

  function pageHref(p: number) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (subjectId) params.set("subject", subjectId);
    if (status) params.set("status", status);
    if (type) params.set("type", type);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return (s ? `/studio/questions?${s}` : "/studio/questions") as "/studio/questions";
  }

  return (
    <>
      <PageHeader
        title="Question bank"
        description="Questions for practice exams. Students only get published questions from published subjects."
        actions={subjects.length ? <LinkButton href={subjectId ? `/studio/questions/new?subject=${subjectId}` : "/studio/questions/new"} icon={<Plus className="size-4" />}>New question</LinkButton> : null}
      />
      <Card>
        <CardBody>
          <form className="grid gap-3 md:grid-cols-[1fr_12rem_10rem_11rem_auto] md:items-end" role="search" action="/studio/questions">
            <div>
              <label htmlFor="q" className="mb-1 block text-sm font-medium text-slate-700">Question or topic</label>
              <Input id="q" name="q" defaultValue={query} maxLength={100} placeholder="Search questions" />
            </div>
            <div>
              <label htmlFor="subject" className="mb-1 block text-sm font-medium text-slate-700">Subject</label>
              <Select id="subject" name="subject" defaultValue={subjectId ?? ""}>
                <option value="">All your subjects</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </Select>
            </div>
            <div>
              <label htmlFor="status" className="mb-1 block text-sm font-medium text-slate-700">Status</label>
              <Select id="status" name="status" defaultValue={status ?? ""}>
                <option value="">Any status</option>
                {CONTENT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </Select>
            </div>
            <div>
              <label htmlFor="type" className="mb-1 block text-sm font-medium text-slate-700">Type</label>
              <Select id="type" name="type" defaultValue={type ?? ""}>
                <option value="">Any type</option>
                {QUESTION_TYPES.map((t) => <option key={t} value={t}>{QUESTION_TYPE_LABELS[t]}</option>)}
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="secondary">Filter</Button>
              {filtered ? <Link href="/studio/questions" className={buttonClasses("ghost")}>Clear</Link> : null}
            </div>
          </form>
        </CardBody>
      </Card>

      <p className="text-sm text-slate-500" aria-live="polite">
        {total === 1 ? "1 question" : `${total} questions`}{filtered ? " match" : ""}
      </p>

      {questions.length === 0 ? (
        <EmptyState icon={<ClipboardList className="size-6" />} title={filtered ? "No questions match" : "No questions yet"} description={filtered ? "Try other filters." : "Add the first question for your subjects."} />
      ) : (
        <ul className="space-y-2">
          {questions.map((q) => (
            <li key={q.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <Link href={`/studio/questions/${q.id}`} className="font-medium text-navy-900 underline-offset-2 hover:underline">
                {q.stem.length > 180 ? `${q.stem.slice(0, 180)}…` : q.stem}
              </Link>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <StatusBadge status={q.status} />
                <Badge tone="slate">{QUESTION_TYPE_LABELS[q.type]}</Badge>
                <span>{q.subject}{q.topic ? ` · ${q.topic}` : ""} · {q.difficulty}</span>
                {q.isFree ? <Badge tone="green">Free plan</Badge> : null}
                {q.isSample ? <SampleBadge /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={pageHref(page - 1)} className={buttonClasses("secondary", "sm")}>Previous</Link> : <span />}
          <span className="text-slate-500">Page {Math.min(page, pages)} of {pages}</span>
          {page < pages ? <Link href={pageHref(page + 1)} className={buttonClasses("secondary", "sm")}>Next</Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}
