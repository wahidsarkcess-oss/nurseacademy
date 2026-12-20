import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { deploymentConfigProblem, NOT_SET_UP_HTML } from "@/lib/deploy-config";

/**
 * Runs before each page. It refreshes the Supabase session cookie in
 * production, passes the current path to pages (for "return to" links after
 * sign-in) and sends people without a session to the sign-in page.
 *
 * This is only a convenience check. Every page, action and database query
 * checks the person again on the server, and Row Level Security has the
 * final say.
 */
const PROTECTED = [
  "/dashboard", "/profile", "/notifications", "/search", "/learn", "/admin", "/studio", "/exams", "/flashcards",
  "/tutor", "/skills", "/calculators", "/references", "/notes", "/progress", "/plans",
];
const DEMO_COOKIE = "na_demo_session";

function isProductionMode(): boolean {
  if (process.env.NURSEACADEMY_FORCE_DEMO === "true") return false;
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.DATABASE_URL,
  );
}

export async function proxy(request: NextRequest) {
  // Refuse to serve anything when the settings would start the demo by accident on a real website.
  const problem = deploymentConfigProblem(process.env);
  if (problem) {
    console.error(`NurseAcademy is not set up correctly. ${problem.detail}`);
    return new NextResponse(NOT_SET_UP_HTML, {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": "3600" },
    });
  }

  const { pathname, search } = request.nextUrl;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-na-pathname", pathname + search);

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  let signedIn = false;

  if (isProductionMode()) {
    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request: { headers: requestHeaders } });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    signedIn = Boolean(data.user);
  } else {
    signedIn = Boolean(request.cookies.get(DEMO_COOKIE)?.value);
  }

  const needsSession = PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (needsSession && !signedIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!api/payments/|api/cron/|_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
