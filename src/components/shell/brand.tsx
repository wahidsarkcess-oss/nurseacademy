import { HeartPulse } from "lucide-react";
import Link from "next/link";
import { cn } from "@/components/ui/cn";

export function Brand({ light, href = "/dashboard" }: { light?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-bold tracking-tight">
      <span className="flex size-8 items-center justify-center rounded-lg bg-teal-500 text-white">
        <HeartPulse className="size-5" aria-hidden />
      </span>
      <span className={cn("text-lg", light ? "text-white" : "text-navy-900")}>NurseAcademy</span>
    </Link>
  );
}
