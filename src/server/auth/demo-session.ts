import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { env } from "@/server/env";

export const DEMO_COOKIE = "na_demo_session";
const key = () => new TextEncoder().encode(env.demoSessionSecret);

type Purpose = "session" | "verify" | "reset";

export async function signToken(payload: Record<string, unknown>, purpose: Purpose, expiresIn: string): Promise<string> {
  return new SignJWT({ ...payload, purpose })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key());
}

export async function verifyToken<T extends Record<string, unknown>>(token: string, purpose: Purpose): Promise<(T & { sub: string }) | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (payload.purpose !== purpose || typeof payload.sub !== "string") return null;
    return payload as T & { sub: string };
  } catch {
    return null;
  }
}

export async function setDemoSession(userId: string, email: string): Promise<void> {
  const token = await signToken({ sub: userId, email }, "session", "7d");
  (await cookies()).set(DEMO_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearDemoSession(): Promise<void> {
  (await cookies()).delete(DEMO_COOKIE);
}

export async function readDemoSession(): Promise<{ id: string; email: string } | null> {
  const token = (await cookies()).get(DEMO_COOKIE)?.value;
  if (!token) return null;
  const payload = await verifyToken<{ email?: string }>(token, "session");
  return payload ? { id: payload.sub, email: String(payload.email ?? "") } : null;
}
