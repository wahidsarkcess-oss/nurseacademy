import { BarChart3, BookOpen, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { Brand } from "@/components/shell/brand";
import { DemoBanner } from "@/components/shell/demo-banner";
import { LinkButton } from "@/components/ui/button";
import { getCurrentUser } from "@/server/auth/current-user";
import { isDemoMode } from "@/server/env";

/** Only features that are built are described here; the list grows with each phase. */
const features = [
  {
    icon: BookOpen,
    title: "30 nursing subjects, organised",
    text: "Subjects, modules and lessons arranged by programme, level and semester, with a lesson reader, bookmarks, notes, highlights and search. Sample material is clearly labelled until it is checked against your curriculum.",
  },
  {
    icon: BarChart3,
    title: "Progress you can trust",
    text: "Your dashboard shows lessons completed, study time, streaks and subject progress, calculated from your own study records.",
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    text: "Your records are visible only to you, your educators and administrators. Database access rules enforce this, not just the app's screens.",
  },
];

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="min-h-screen bg-white">
      {isDemoMode() ? <DemoBanner /> : null}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Brand href="/" />
        <nav className="flex items-center gap-2">
          <LinkButton href="/login" variant="ghost">
            Sign in
          </LinkButton>
          <LinkButton href="/register" variant="accent">
            Create account
          </LinkButton>
        </nav>
      </header>
      <main>
        <section className="bg-navy-900">
          <div className="mx-auto max-w-6xl px-6 py-20 text-white">
            <p className="text-sm font-semibold uppercase tracking-wider text-teal-300">For nursing students in Ghana</p>
            <h1 className="mt-3 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Study nursing with structure, practice and a clear view of your progress.</h1>
            <p className="mt-5 max-w-2xl text-lg text-navy-100">
              NurseAcademy brings your subjects, lessons and study plan into one place that works on your phone and your laptop.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/register" variant="accent" size="lg">
                Start studying free
              </LinkButton>
              <LinkButton href="/login" variant="secondary" size="lg">
                {isDemoMode() ? "Try a demo account" : "Sign in"}
              </LinkButton>
              <LinkButton href="/tools/calculators" variant="ghost" size="lg" className="text-white hover:bg-navy-800">
                Nursing calculators, no sign-in
              </LinkButton>
            </div>
          </div>
        </section>
        <section className="mx-auto grid max-w-6xl gap-6 px-6 py-16 md:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="rounded-2xl border border-slate-200 p-6">
              <f.icon className="size-8 text-teal-600" aria-hidden />
              <h2 className="mt-4 text-lg font-semibold text-navy-900">{f.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.text}</p>
            </div>
          ))}
        </section>
        <section className="border-t border-slate-200 bg-surface">
          <div className="mx-auto max-w-6xl px-6 py-10 text-sm text-slate-600">
            <p className="font-semibold text-navy-900">Important</p>
            <p className="mt-1 max-w-3xl">
              NurseAcademy is a study aid. It is not affiliated with or approved by the Nursing and Midwifery Council of Ghana. Sample lessons and
              practice material are labelled as samples and are not official syllabuses or examination papers. In clinical practice, always follow your
              institution&apos;s protocols and qualified supervision.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
