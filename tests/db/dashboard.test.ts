import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Driver } from "@/server/db/types";
import { loadDashboard, loadStaffOverview } from "@/server/services/dashboard";
import { ADMIN, as, createStudent, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;
beforeAll(async () => {
  driver = await freshDb();
});
afterAll(async () => driver.close());

describe("student dashboard", () => {
  it("computes the demo student's figures from their records", async () => {
    const d = await as(driver, STUDENT, (sql) => loadDashboard(sql, STUDENT));
    expect(d.enrolledSubjects).toHaveLength(5);
    expect(d.lessonsCompleted).toBe(3);
    // 3 completed lessons out of all published lessons in the 5 enrolled subjects
    expect(d.overallProgress).toBe(Math.round((3 / d.totalLessonsInEnrolled) * 1000) / 10);
    expect(d.streak).toBe(5);
    expect(d.weekly).toHaveLength(7);
    expect(d.weeklyMinutes).toBeGreaterThan(0);
    expect(d.exams).toEqual({ attempts: 0, averagePercentage: null, best: null });
    expect(d.tasks).toHaveLength(3);
    expect(d.continueLearning?.status).toBe("in_progress");
  });

  it("shows a new student zeros, not invented numbers", async () => {
    const id = await createStudent(driver, "Esi New");
    const d = await as(driver, id, (sql) => loadDashboard(sql, id));
    expect(d.enrolledSubjects).toHaveLength(0);
    expect(d.lessonsCompleted).toBe(0);
    expect(d.overallProgress).toBe(0);
    expect(d.streak).toBe(0);
    expect(d.weeklyMinutes).toBe(0);
    expect(d.recentlyViewed).toHaveLength(0);
    expect(d.tasks).toHaveLength(0);
    expect(d.continueLearning).toBeNull();
  });

  it("cannot read another student's dashboard data", async () => {
    const id = await createStudent(driver, "Nosy Student");
    const d = await as(driver, id, (sql) => loadDashboard(sql, STUDENT));
    expect(d.enrolledSubjects).toHaveLength(0);
    expect(d.lessonsCompleted).toBe(0);
    expect(d.tasks).toHaveLength(0);
    expect(d.weeklyMinutes).toBe(0);
  });

  it("marks Pro lessons as locked for a free student", async () => {
    const d = await as(driver, STUDENT, (sql) => loadDashboard(sql, STUDENT));
    const anatomy = d.recommended.find((r) => r.subjectSlug === "anatomy-and-physiology");
    expect(anatomy?.locked).toBe(true);
  });
});

describe("staff overview", () => {
  it("lists only an educator's assigned subjects", async () => {
    const o = await as(driver, EDUCATOR, (sql) => loadStaffOverview(sql, EDUCATOR, "educator"));
    expect(o.subjects.map((s) => s.title).sort()).toEqual(["Anatomy and Physiology", "Fundamentals of Nursing", "Pharmacology"]);
    expect(o.people).toBeNull();
  });

  it("gives administrators platform totals", async () => {
    const o = await as(driver, ADMIN, (sql) => loadStaffOverview(sql, ADMIN, "admin"));
    expect(o.subjects).toHaveLength(30);
    expect(o.people?.find((p) => p.role === "admin")?.count).toBe(1);
  });

  it("does not give a student platform totals even if asked", async () => {
    const o = await as(driver, STUDENT, (sql) => loadStaffOverview(sql, STUDENT, "admin"));
    expect(o.subjects.length).toBe(30); // published subjects are public to signed-in users
    // A student sees only their own profile, never other students.
    expect(o.people?.find((p) => p.role === "student")?.count).toBe(1);
  });
});
