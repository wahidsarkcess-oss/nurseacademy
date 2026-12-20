/**
 * Checks that the app is not about to run the demo by accident.
 *
 * Demo mode keeps everything in one server's memory and has demo accounts
 * whose passwords are published, including an administrator. That is fine on
 * a computer you are trying the app on, and dangerous on a public website,
 * where real sign-ups would vanish and anyone could sign in as the demo
 * administrator. So the app refuses to start the demo when:
 * - some, but not all, of the three Supabase settings are present (a typing
 *   slip or a missed variable on the host), or
 * - none are present and it is running on a hosting service.
 *
 * Setting NURSEACADEMY_FORCE_DEMO=true runs the demo on purpose anywhere.
 *
 * This file has no server-only imports so that the proxy (which runs before
 * every page) and the server code share exactly the same rule.
 */

export const SUPABASE_SETTINGS = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "DATABASE_URL"] as const;

/** Environment variables that hosting services set on their own servers. */
const HOSTING_MARKERS = [
  "VERCEL",
  "NETLIFY",
  "RENDER",
  "RAILWAY_ENVIRONMENT",
  "FLY_APP_NAME",
  "K_SERVICE",
  "HEROKU_APP_ID",
  "KOYEB_SERVICE_NAME",
  "CF_PAGES",
] as const;

type Env = Record<string, string | undefined>;

function has(env: Env, name: string): boolean {
  return Boolean(env[name]?.trim());
}

/** True for a site address on the internet; false for a local address, or one that can't be read. */
function isPublicAddress(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return false;
  }
  return !(host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host.endsWith(".local"));
}

/** True when the app appears to be running on a hosting service rather than someone's own computer. */
export function looksHosted(env: Env): boolean {
  if (HOSTING_MARKERS.some((name) => has(env, name))) return true;
  const siteUrl = env.NEXT_PUBLIC_SITE_URL?.trim();
  return Boolean(siteUrl) && isPublicAddress(siteUrl!);
}

export type ConfigProblem = { reason: "partial_supabase" | "demo_on_host"; detail: string };

/**
 * Returns a problem when the settings would start the demo by accident, or
 * null when the app may start (production with all settings, or the demo
 * on a local computer or on purpose).
 */
export function deploymentConfigProblem(env: Env): ConfigProblem | null {
  if (env.NURSEACADEMY_FORCE_DEMO?.trim() === "true") return null;
  const missing = SUPABASE_SETTINGS.filter((name) => !has(env, name));
  if (missing.length === 0) return null;
  if (missing.length < SUPABASE_SETTINGS.length) {
    return {
      reason: "partial_supabase",
      detail: `Some Supabase settings are missing: ${missing.join(", ")}. Add them, or set NURSEACADEMY_FORCE_DEMO=true to run the demo on purpose.`,
    };
  }
  if (looksHosted(env)) {
    return {
      reason: "demo_on_host",
      detail:
        "No Supabase settings are set, so the app would run the demo (published demo passwords, data kept in memory) on a hosted site. Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and DATABASE_URL, or set NURSEACADEMY_FORCE_DEMO=true to run the demo on purpose.",
    };
  }
  return null;
}

/** Thrown by server code when the settings would start the demo by accident. */
export class DeploymentConfigError extends Error {
  constructor(readonly problem: ConfigProblem) {
    super(`NurseAcademy is not set up correctly. ${problem.detail}`);
    this.name = "DeploymentConfigError";
  }
}

/** The page every visitor sees while the site is not set up. Says nothing about the settings themselves. */
export const NOT_SET_UP_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>NurseAcademy is not available</title>
<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.25rem;color:#0f2a44;line-height:1.5}h1{font-size:1.4rem}</style>
</head><body><h1>NurseAcademy is not available right now</h1>
<p>The site is being set up. Please try again later.</p>
<p>If you run this site, check the server log: the database settings are incomplete.</p></body></html>`;
