import { migrationFiles } from "./migrations";
import { PGliteDriver } from "./pglite-driver";
import { seedSampleContent } from "./seed";
import { seedDemoAccounts } from "./seed-demo";

/**
 * Builds the in-memory demo database: Supabase stand-in, migrations, sample
 * content and the three demo accounts. Everything resets when the server restarts.
 */
export async function createDemoDatabase(): Promise<PGliteDriver> {
  const driver = await PGliteDriver.create();
  for (const file of migrationFiles()) {
    try {
      await driver.exec(file.sql);
    } catch (err) {
      throw new Error(`Demo database: migration ${file.name} failed: ${(err as Error).message}`);
    }
  }
  await driver.transaction((sql) => seedSampleContent(sql));
  await driver.transaction((sql) => seedDemoAccounts(sql));
  return driver;
}
