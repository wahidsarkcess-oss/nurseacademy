import { Bell, BookOpen, Bot, Calculator, ChartLine, ClipboardCheck, HeartPulse, Layers, LayoutDashboard, Library, NotebookPen, PenSquare, Search, ShieldCheck, UserRound } from "lucide-react";
import type { NavIcon as NavIconName } from "./nav";

const icons = { dashboard: LayoutDashboard, bell: Bell, user: UserRound, learn: BookOpen, search: Search, exams: ClipboardCheck, tutor: Bot, skills: HeartPulse, calculators: Calculator, references: Library, flashcards: Layers, notes: NotebookPen, progress: ChartLine, studio: PenSquare, admin: ShieldCheck } satisfies Record<NavIconName, unknown>;

export function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  const Icon = icons[name];
  return <Icon className={className} aria-hidden />;
}
