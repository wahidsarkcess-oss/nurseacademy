import "server-only";
import { DeploymentConfigError, deploymentConfigProblem } from "@/lib/deploy-config";

/**
 * Server configuration. NurseAcademy runs in one of two modes:
 * - production: Supabase Auth + Supabase Postgres (all three variables below are set)
 * - demo: an in-process database with sample accounts, used when none of them is set on a local
 *   computer, or when NURSEACADEMY_FORCE_DEMO=true. With only some of them set, or none on a
 *   hosting service, the app refuses to start the demo (src/lib/deploy-config.ts).
 *
 * Secrets are read only on the server and never sent to the browser.
 */
export type AppMode = "production" | "demo";

function read(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export const env = {
  supabaseUrl: read("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: read("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  databaseUrl: read("DATABASE_URL"),
  // Server only. Used for private file storage (lesson materials), never sent to the browser.
  supabaseServiceRoleKey: read("SUPABASE_SERVICE_ROLE_KEY"),
  storageBucket: read("STORAGE_BUCKET") ?? "learning-materials",
  siteUrl: read("NEXT_PUBLIC_SITE_URL") ?? "http://localhost:3000",
  demoSessionSecret:
    read("DEMO_SESSION_SECRET") ?? "nurseacademy-demo-only-secret-do-not-use-for-real-data",
  forceDemo: read("NURSEACADEMY_FORCE_DEMO") === "true",
  appTimezone: read("APP_TIMEZONE") ?? "Africa/Accra",
  // Server only. The scheduler sends it as "Authorization: Bearer <secret>".
  cronSecret: read("CRON_SECRET"),
};

export function appMode(): AppMode {
  // Never fall back to the demo by accident on a real website (see src/lib/deploy-config.ts).
  const problem = deploymentConfigProblem(process.env);
  if (problem) throw new DeploymentConfigError(problem);
  if (env.forceDemo) return "demo";
  return env.supabaseUrl && env.supabaseAnonKey && env.databaseUrl ? "production" : "demo";
}

export function isDemoMode(): boolean {
  return appMode() === "demo";
}
