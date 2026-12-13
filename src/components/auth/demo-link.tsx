import Link from "next/link";

/** In demo mode no email is sent, so the link that would be emailed is shown here instead. */
export function DemoLink({ href, label }: { href: string; label: string }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-semibold">Demo mode: no email was sent</p>
      <p className="mt-1">In production this link arrives by email. For the demo you can open it here:</p>
      <Link href={href} className="mt-2 inline-block font-medium text-amber-950 underline">
        {label}
      </Link>
    </div>
  );
}
