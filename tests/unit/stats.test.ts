import { describe, expect, it } from "vitest";
import { addDays, average, dailySeries, formatMinutes, percentage, studyStreak, todayIn } from "@/lib/stats";

describe("study statistics", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("counts a streak ending today", () => {
    expect(studyStreak(["2026-12-13", "2026-12-12", "2026-12-11", "2026-12-09"], "2026-12-13")).toBe(3);
  });

  it("keeps yesterday's streak alive before today's first study", () => {
    expect(studyStreak(["2026-12-12", "2026-12-11"], "2026-12-13")).toBe(2);
  });

  it("returns zero when the last activity was two days ago", () => {
    expect(studyStreak(["2026-12-11"], "2026-12-13")).toBe(0);
    expect(studyStreak([], "2026-12-13")).toBe(0);
  });

  it("fills a seven-day series with zero for days without study", () => {
    const series = dailySeries([{ day: "2026-12-13", seconds: 1800 }, { day: "2026-12-10", seconds: 90 }], "2026-12-13");
    expect(series).toHaveLength(7);
    expect(series[0]).toEqual({ day: "2026-12-07", minutes: 0 });
    expect(series[3]).toEqual({ day: "2026-12-10", minutes: 2 });
    expect(series[6]).toEqual({ day: "2026-12-13", minutes: 30 });
  });

  it("handles percentages and averages without dividing by zero", () => {
    expect(percentage(3, 8)).toBe(37.5);
    expect(percentage(1, 0)).toBe(0);
    expect(average([])).toBeNull();
    expect(average([50, 75, 80])).toBe(68.3);
  });

  it("reads today's date in Accra", () => {
    expect(todayIn("Africa/Accra", new Date("2026-12-13T23:30:00Z"))).toBe("2026-12-13");
    expect(todayIn("Asia/Tokyo", new Date("2026-12-13T23:30:00Z"))).toBe("2026-12-14");
  });

  it("formats minutes for people", () => {
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(120)).toBe("2 h");
    expect(formatMinutes(135)).toBe("2 h 15 min");
  });
});
