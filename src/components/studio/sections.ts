/** Content studio sections that have a page. `roles` limits who sees the link; the page checks again on the server. */
export const STUDIO_SECTIONS = [
  { href: "/studio", label: "Subjects and lessons" },
  { href: "/studio/questions", label: "Question bank" },
  { href: "/studio/skills", label: "Clinical skills" },
  { href: "/studio/decks", label: "Flashcard collections" },
  { href: "/studio/students", label: "Students" },
  { href: "/studio/references", label: "Reference tables", roles: ["admin"] },
] as const satisfies readonly { href: string; label: string; roles?: readonly ("educator" | "admin")[] }[];

export function studioSectionsFor(role: "educator" | "admin") {
  return STUDIO_SECTIONS.filter((s) => !("roles" in s) || (s.roles as readonly string[]).includes(role)).map(({ href, label }) => ({ href, label }));
}
