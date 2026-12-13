import { describe, expect, it } from "vitest";
import { describeInterval, KNOWN_AFTER_DAYS, MAX_INTERVAL_DAYS, MIN_EASE, NEW_CARD, schedule, type CardState } from "@/lib/srs";

const now = new Date("2026-12-13T10:00:00Z");
const days = (d: Date) => Math.round((d.getTime() - now.getTime()) / 86_400_000);

describe("spaced repetition", () => {
  it("brings a failed card back in ten minutes and counts the lapse", () => {
    const r = schedule({ ease: 2.5, intervalDays: 10, repetitions: 4, lapses: 1 }, "again", now);
    expect(r.repetitions).toBe(0);
    expect(r.lapses).toBe(2);
    expect(r.intervalDays).toBe(0);
    expect(r.dueAt.getTime() - now.getTime()).toBe(10 * 60_000);
    expect(r.ease).toBeLessThan(2.5);
    expect(r.known).toBe(false);
  });

  it("spaces a new card one day, then six, then by its ease", () => {
    const first = schedule(NEW_CARD, "good", now);
    expect(first.intervalDays).toBe(1);
    expect(days(first.dueAt)).toBe(1);
    const second = schedule(first, "good", now);
    expect(second.intervalDays).toBe(6);
    const third = schedule(second, "good", now);
    expect(third.intervalDays).toBe(Math.round(6 * third.ease));
  });

  it("gives easy answers longer gaps and hard answers shorter ones", () => {
    const state: CardState = { ease: 2.5, intervalDays: 10, repetitions: 3, lapses: 0 };
    const hard = schedule(state, "hard", now);
    const good = schedule(state, "good", now);
    const easy = schedule(state, "easy", now);
    expect(hard.intervalDays).toBeLessThan(good.intervalDays);
    expect(good.intervalDays).toBeLessThan(easy.intervalDays);
    expect(hard.ease).toBeLessThan(2.5);
    expect(easy.ease).toBeGreaterThan(2.5);
    expect(hard.intervalDays).toBeGreaterThan(state.intervalDays);
  });

  it("keeps ease and intervals within their limits", () => {
    let state: CardState = NEW_CARD;
    for (let i = 0; i < 20; i++) state = schedule(state, "again", now);
    expect(state.ease).toBe(MIN_EASE);
    let up: CardState = { ease: 3.5, intervalDays: 300, repetitions: 10, lapses: 0 };
    up = schedule(up, "easy", now);
    expect(up.intervalDays).toBe(MAX_INTERVAL_DAYS);
    expect(up.ease).toBeLessThanOrEqual(3.5);
  });

  it("marks a card known once it is scheduled three weeks ahead", () => {
    const r = schedule({ ease: 2.5, intervalDays: 10, repetitions: 3, lapses: 0 }, "good", now);
    expect(r.intervalDays).toBeGreaterThanOrEqual(KNOWN_AFTER_DAYS);
    expect(r.known).toBe(true);
  });

  it("describes intervals in plain words", () => {
    expect(describeInterval({ intervalDays: 0 })).toBe("in 10 minutes");
    expect(describeInterval({ intervalDays: 1 })).toBe("tomorrow");
    expect(describeInterval({ intervalDays: 6 })).toBe("in 6 days");
    expect(describeInterval({ intervalDays: 90 })).toBe("in about 3 months");
  });
});
