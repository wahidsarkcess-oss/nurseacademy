import { describe, expect, it } from "vitest";
import { deploymentConfigProblem, looksHosted } from "@/lib/deploy-config";

const FULL = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  DATABASE_URL: "postgresql://user:pass@host:6543/postgres",
};

describe("demo-mode guard", () => {
  it("allows production when all three Supabase settings are present, on a host or not", () => {
    expect(deploymentConfigProblem(FULL)).toBeNull();
    expect(deploymentConfigProblem({ ...FULL, VERCEL: "1" })).toBeNull();
  });

  it("allows the demo on someone's own computer", () => {
    expect(deploymentConfigProblem({})).toBeNull();
    expect(deploymentConfigProblem({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })).toBeNull();
    expect(deploymentConfigProblem({ NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3000", NODE_ENV: "production" })).toBeNull();
  });

  it("refuses when only some Supabase settings are present, naming the missing ones", () => {
    const problem = deploymentConfigProblem({ ...FULL, DATABASE_URL: "  " });
    expect(problem?.reason).toBe("partial_supabase");
    expect(problem?.detail).toContain("DATABASE_URL");
    expect(problem?.detail).not.toContain("NEXT_PUBLIC_SUPABASE_URL,");
  });

  it("refuses the demo on a hosting service", () => {
    expect(deploymentConfigProblem({ VERCEL: "1" })?.reason).toBe("demo_on_host");
    expect(deploymentConfigProblem({ RENDER: "true" })?.reason).toBe("demo_on_host");
    expect(deploymentConfigProblem({ NEXT_PUBLIC_SITE_URL: "https://nurseacademy.example" })?.reason).toBe("demo_on_host");
  });

  it("allows the demo anywhere when it is switched on on purpose", () => {
    expect(deploymentConfigProblem({ VERCEL: "1", NURSEACADEMY_FORCE_DEMO: "true" })).toBeNull();
    expect(deploymentConfigProblem({ DATABASE_URL: "x", NURSEACADEMY_FORCE_DEMO: "true" })).toBeNull();
    expect(deploymentConfigProblem({ VERCEL: "1", NURSEACADEMY_FORCE_DEMO: "false" })?.reason).toBe("demo_on_host");
  });

  it("recognises hosting services and public addresses", () => {
    expect(looksHosted({})).toBe(false);
    expect(looksHosted({ NETLIFY: "true" })).toBe(true);
    expect(looksHosted({ NEXT_PUBLIC_SITE_URL: "not a url" })).toBe(false);
    expect(looksHosted({ NEXT_PUBLIC_SITE_URL: "https://my-app.vercel.app" })).toBe(true);
  });
});
