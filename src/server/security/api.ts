import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser, getSessionIdentity } from "@/server/auth/current-user";
import type { CurrentUser } from "@/server/auth/types";

/** JSON that browsers and proxies must not store. */
export function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

/** The signed-in, verified, active person for an API route, or null. */
export async function apiUser(): Promise<CurrentUser | null> {
  const identity = await getSessionIdentity();
  if (!identity || !identity.emailVerified) return null;
  return getCurrentUser();
}

/**
 * Rejects requests that a browser sent from another site. Session cookies are
 * SameSite=Lax already; this is a second check for routes that change data.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  try {
    return new URL(origin).host === new URL(request.url).host || origin === process.env.NEXT_PUBLIC_SITE_URL;
  } catch {
    return false;
  }
}
