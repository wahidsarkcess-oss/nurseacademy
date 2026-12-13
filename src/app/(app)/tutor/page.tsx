import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageSquarePlus, ShieldAlert } from "lucide-react";
import { z } from "zod";
import { DeleteConversationButton } from "@/components/tutor/delete-conversation-button";
import { MessageBubble, TutorChat } from "@/components/tutor/tutor-chat";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { PageHeader } from "@/components/ui/feedback";
import { sampleTutorConversations } from "@/content/sample/tutor";
import { formatDateTime } from "@/lib/format";
import { aiConfigured } from "@/server/ai/config";
import { TUTOR_MODE_LABELS } from "@/server/ai/types";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { env } from "@/server/env";
import { isTutorMode, listConversations, loadConversation, tutorAllowance } from "@/server/services/tutor";

export const metadata: Metadata = { title: "AI tutor" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function TutorPage(props: PageProps<"/tutor">) {
  const user = await requireUser();
  const search = await props.searchParams;
  const requested = first(search.c);
  const conversationId = requested ? z.uuid().safeParse(requested) : null;
  if (conversationId && !conversationId.success) notFound();

  const configured = aiConfigured();
  const { conversations, active, allowance } = await asCurrentUser(async (sql) => ({
    conversations: await listConversations(sql),
    active: conversationId?.success ? await loadConversation(sql, conversationId.data) : null,
    allowance: await tutorAllowance(sql, user.id, env.appTimezone),
  }));
  if (conversationId?.success && !active) notFound();

  const promptParam = first(search.prompt) ?? "";
  const modeParam = first(search.mode);
  const lastMode = active?.messages.at(-1)?.mode;
  const mode = isTutorMode(modeParam) ? modeParam : (lastMode ?? "simple");

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI tutor"
        description="Ask about nursing concepts, terms, calculations and clinical scenarios, or ask for revision notes and practice questions."
        actions={configured ? <Badge tone="teal">AI service connected</Badge> : <Badge tone="amber">No AI service connected</Badge>}
      />

      <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
        <p>
          The AI tutor is a study aid and can be wrong. Check any drug dose, normal range or clinical step against current
          authoritative references and your local protocols before relying on it, and never use it to make decisions about a real
          patient. Ask your supervising nurse, midwife or doctor about real care.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
        <aside className="space-y-3" aria-label="Your conversations">
          <Link
            href="/tutor"
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-navy-900 hover:bg-slate-50"
          >
            <MessageSquarePlus className="size-4" aria-hidden /> New conversation
          </Link>
          {conversations.length ? (
            <ul className="space-y-1">
              {conversations.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/tutor?c=${c.id}`}
                    aria-current={active?.id === c.id ? "page" : undefined}
                    className={cn(
                      "block rounded-xl px-3 py-2 text-sm",
                      active?.id === c.id ? "bg-navy-800 text-white" : "text-slate-700 hover:bg-slate-100",
                    )}
                  >
                    <span className="line-clamp-2">{c.title}</span>
                    <span className={cn("text-xs", active?.id === c.id ? "text-navy-100" : "text-slate-400")}>
                      {formatDateTime(c.updatedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-1 text-sm text-slate-500">Your saved conversations will appear here.</p>
          )}
        </aside>

        <Card>
          <CardHeader
            title={active?.title ?? "New conversation"}
            description={
              configured
                ? `${allowance.remaining} of ${allowance.daily} answers left today on your plan`
                : "Questions are not sent anywhere until an administrator connects an AI service."
            }
            action={active ? <DeleteConversationButton conversationId={active.id} title={active.title} /> : undefined}
          />
          <CardBody>
            <TutorChat
              key={active?.id ?? "new"}
              configured={configured}
              conversationId={active?.id ?? null}
              initialMessages={active?.messages ?? []}
              initialPrompt={active ? "" : promptParam}
              initialMode={mode}
              remaining={allowance.remaining}
              daily={allowance.daily}
            />
          </CardBody>
        </Card>
      </div>

      {!configured ? (
        <section className="space-y-4" aria-labelledby="sample-heading">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="sample-heading" className="text-lg font-semibold text-navy-900">
              Sample conversations
            </h2>
            <SampleBadge />
          </div>
          <p className="text-sm text-slate-600">
            These examples were written in advance to show what the tutor does. They are not live answers from an AI service.
          </p>
          <div className="grid gap-4 xl:grid-cols-3">
            {sampleTutorConversations.map((c) => (
              <Card key={c.id}>
                <CardHeader title={c.title} description={`Sample · ${TUTOR_MODE_LABELS[c.mode].label}`} />
                <CardBody className="space-y-4">
                  {c.messages.map((m, i) => (
                    <MessageBubble key={i} message={{ ...m, mode: c.mode }} sample />
                  ))}
                </CardBody>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
