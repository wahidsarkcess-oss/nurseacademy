import { describe, expect, it } from "vitest";
import { formatClock, formatDuration, formatPercent } from "@/lib/format";

describe("formatting", () => {
  it("formats durations", () => {
    expect(formatDuration(45)).toBe("45 s");
    expect(formatDuration(600)).toBe("10 min");
    expect(formatDuration(725)).toBe("12 min 5 s");
    expect(formatDuration(3780)).toBe("1 h 3 min");
    expect(formatDuration(null)).toBe("Not recorded");
    expect(formatDuration(-1)).toBe("Not recorded");
  });
  it("formats a countdown clock", () => {
    expect(formatClock(545)).toBe("9:05");
    expect(formatClock(3729)).toBe("1:02:09");
    expect(formatClock(-4)).toBe("0:00");
  });
  it("formats percentages", () => {
    expect(formatPercent(62.5)).toBe("62.5%");
    expect(formatPercent(75)).toBe("75%");
    expect(formatPercent(66.666)).toBe("66.7%");
    expect(formatPercent(null)).toBe("Not marked");
  });
});
