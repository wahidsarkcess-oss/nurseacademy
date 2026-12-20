import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sampleDecks } from "@/content/sample/flashcards";
import { seedId } from "@/server/db/ids";
import type { Driver } from "@/server/db/types";
import {
  AdminError,
  assignEducator,
  listAuditLog,
  listUsers,
  loadAdminOverview,
  setUserActive,
  setUserRole,
  unassignEducator,
} from "@/server/services/admin";
import { ADMIN, as, createStudent, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;
let newcomer: string;
const SUBJECT = seedId("subject:pharmacology");

beforeAll(async () => {
  driver = await freshDb();
  newcomer = await createStudent(driver, "Abena Newcomer");
}, 120_000);

afterAll(async () => {
  await driver?.close();
});

describe("people and roles", () => {
  it("lets an administrator list and search everyone", async () => {
    const all = await as(driver, ADMIN, (sql) => listUsers(sql));
    expect(all.total).toBeGreaterThanOrEqual(4);
    const found = await as(driver, ADMIN, (sql) => listUsers(sql, { query: "Newcomer" }));
    expect(found.users.map((u) => u.id)).toEqual([newcomer]);
    const admins = await as(driver, ADMIN, (sql) => listUsers(sql, { role: "admin" }));
    expect(admins.users.every((u) => u.role === "admin")).toBe(true);
    // % is matched as a character, not a wildcard.
    const percent = await as(driver, ADMIN, (sql) => listUsers(sql, { query: "%" }));
    expect(percent.total).toBe(0);
  });

  it("shows students only themselves and educators only their own students", async () => {
    const asStudent = await as(driver, STUDENT, (sql) => listUsers(sql));
    expect(asStudent.users.map((u) => u.id)).toEqual([STUDENT]);
    const asEducator = await as(driver, EDUCATOR, (sql) => listUsers(sql));
    expect(asEducator.users.map((u) => u.id)).not.toContain(newcomer);
  });

  it("changes roles and account status, and records both in the audit log", async () => {
    await as(driver, ADMIN, (sql) => setUserRole(sql, newcomer, "educator"));
    await as(driver, ADMIN, (sql) => setUserActive(sql, newcomer, false));
    const [row] = await driver.transaction((sql) =>
      sql.query<{ role: string; is_active: boolean }>("select role, is_active from public.profiles where id = $1", [newcomer]),
    );
    expect(row).toEqual({ role: "educator", is_active: false });
    const log = await as(driver, ADMIN, (sql) => listAuditLog(sql, { entityType: "profiles" }));
    expect(log.entries.map((e) => e.action)).toEqual(expect.arrayContaining(["set_role", "deactivate_user"]));
    expect(log.entries[0]!.actorName).toBeTruthy();
    await as(driver, ADMIN, (sql) => setUserActive(sql, newcomer, true));
  });

  it("refuses role changes from anyone but an administrator", async () => {
    await expect(as(driver, STUDENT, (sql) => setUserRole(sql, STUDENT, "admin"))).rejects.toBeInstanceOf(AdminError);
    await expect(as(driver, EDUCATOR, (sql) => setUserRole(sql, STUDENT, "educator"))).rejects.toBeInstanceOf(AdminError);
    await expect(as(driver, EDUCATOR, (sql) => setUserActive(sql, STUDENT, false))).rejects.toBeInstanceOf(AdminError);
  });

  it("stops administrators from locking themselves out", async () => {
    await expect(as(driver, ADMIN, (sql) => setUserRole(sql, ADMIN, "student"))).rejects.toThrow(/own admin role/);
    await expect(as(driver, ADMIN, (sql) => setUserActive(sql, ADMIN, false))).rejects.toThrow(/deactivate themselves/);
  });

  it("assigns only educators to subjects, and only administrators can do it", async () => {
    await expect(as(driver, ADMIN, (sql) => assignEducator(sql, STUDENT, SUBJECT))).rejects.toThrow(/Only educators/);
    await as(driver, ADMIN, (sql) => assignEducator(sql, newcomer, SUBJECT));
    const listed = await as(driver, ADMIN, (sql) => listUsers(sql, { query: "Newcomer" }));
    expect(listed.users[0]!.subjects.map((s) => s.id)).toEqual([SUBJECT]);
    await expect(as(driver, EDUCATOR, (sql) => assignEducator(sql, EDUCATOR, SUBJECT))).rejects.toThrow();
    await as(driver, ADMIN, (sql) => unassignEducator(sql, newcomer, SUBJECT));
    await expect(as(driver, ADMIN, (sql) => unassignEducator(sql, newcomer, SUBJECT))).rejects.toBeInstanceOf(AdminError);
  });

  it("keeps the audit log away from non-administrators", async () => {
    const log = await as(driver, EDUCATOR, (sql) => listAuditLog(sql));
    expect(log.total).toBe(0);
  });

  it("counts people and content for the overview", async () => {
    const o = await as(driver, ADMIN, (sql) => loadAdminOverview(sql));
    expect(o.people.admin).toBeGreaterThanOrEqual(1);
    expect(o.people.student).toBeGreaterThanOrEqual(1);
    expect(o.content.find((c) => c.kind === "subjects")!.published).toBe(30);
    expect(o.content.find((c) => c.kind === "flashcard_decks")!.published).toBe(sampleDecks.length);
  });
});
