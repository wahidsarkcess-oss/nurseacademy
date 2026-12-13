import { LinkButton } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="text-sm font-semibold text-teal-700">404</p>
      <h1 className="mt-2 text-2xl font-bold text-navy-900">Page not found</h1>
      <p className="mt-2 max-w-md text-slate-600">The page you were looking for does not exist or has moved.</p>
      <LinkButton href="/dashboard" className="mt-6">
        Go to your dashboard
      </LinkButton>
    </main>
  );
}
