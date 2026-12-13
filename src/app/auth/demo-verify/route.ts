import { NextResponse, type NextRequest } from "next/server";
import { confirmDemoEmail } from "@/server/auth/service";
import { isDemoMode } from "@/server/env";

/** Demo mode only: stands in for the verification email that production sends. */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!isDemoMode() || !(await confirmDemoEmail(token))) {
    return NextResponse.redirect(new URL("/login?reason=link-expired", request.nextUrl));
  }
  return NextResponse.redirect(new URL("/dashboard?verified=1", request.nextUrl));
}
