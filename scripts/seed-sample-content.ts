/**
 * Loads the labelled SAMPLE content (programme structures, 30 subjects,
 * modules and sample lessons) into the database at DATABASE_URL.
 *
 * Run after the migrations, with a connection that owns the tables (the
 * Supabase "postgres" user), because it writes as the system, not as a person:
 *   DATABASE_URL=... npx tsx scripts/seed-sample-content.ts --yes
 *
 * It never creates demo accounts. Safe to run more than once.
 */
import { PostgresDriver } from "../src/server/db/postgres-driver";
import { seedSampleContent } from "../src/server/db/seed";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL first.");
  if (!process.argv.includes("--yes")) {
    console.log("This adds SAMPLE content to the database at DATABASE_URL. Re-run with --yes to continue.");
    process.exit(1);
  }
  const driver = new PostgresDriver(url);
  try {
    await driver.transaction((sql) => seedSampleContent(sql));
    console.log("Sample content loaded. It is labelled as sample and is not official NMC material.");
  } finally {
    await driver.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
