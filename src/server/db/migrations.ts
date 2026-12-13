import fs from "node:fs";
import path from "node:path";

/** SQL files in apply order: the local Supabase stand-in first, then the migrations. */
export function migrationFiles(root = process.cwd()): { name: string; sql: string }[] {
  const dir = path.join(root, "supabase", "migrations");
  const shim = path.join(root, "db", "shim", "supabase-shim.sql");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  return [
    { name: "supabase-shim.sql", sql: fs.readFileSync(shim, "utf8") },
    ...files.map((f) => ({ name: f, sql: fs.readFileSync(path.join(dir, f), "utf8") })),
  ];
}
