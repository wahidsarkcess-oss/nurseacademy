/**
 * Spaced repetition scheduling, based on the SM-2 algorithm.
 *
 * The student grades each card with one of four buttons. "Again" brings the
 * card back in ten minutes and counts a lapse. The other three space the card
 * further apart each time, by an "ease" factor that rises when cards feel easy
 * and falls when they feel hard. Pure functions, so the rules are unit tested
 * and the server simply stores the result.
 */

export type Grade = "again" | "hard" | "good" | "easy";

export const GRADES: readonly Grade[] = ["again", "hard", "good", "easy"];

export const GRADE_LABELS: Record<Grade, string> = {
  again: "Again",
  hard: "Hard",
  good: "Good",
  easy: "Easy",
};

/** SM-2 quality score (0 to 5) stored with each review. */
export const GRADE_QUALITY: Record<Grade, number> = { again: 1, hard: 3, good: 4, easy: 5 };

export type CardState = {
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
};

export type ScheduleResult = CardState & {
  dueAt: Date;
  known: boolean;
  quality: number;
};

export const NEW_CARD: CardState = { ease: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 };

export const MIN_EASE = 1.3;
export const MAX_EASE = 3.5;
export const MAX_INTERVAL_DAYS = 365;
/** A card counts as "known" once it is scheduled at least this far ahead. */
export const KNOWN_AFTER_DAYS = 21;
const RELEARN_MINUTES = 10;
const DAY_MS = 86_400_000;

function clampEase(value: number): number {
  return Math.round(Math.min(MAX_EASE, Math.max(MIN_EASE, value)) * 100) / 100;
}

function clampInterval(days: number): number {
  return Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(days)));
}

/** Works out the next review for a card given how the student graded it. */
export function schedule(state: CardState, grade: Grade, now: Date = new Date()): ScheduleResult {
  const quality = GRADE_QUALITY[grade];
  const ease = clampEase(state.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));

  if (grade === "again") {
    return {
      ease,
      intervalDays: 0,
      repetitions: 0,
      lapses: state.lapses + 1,
      dueAt: new Date(now.getTime() + RELEARN_MINUTES * 60_000),
      known: false,
      quality,
    };
  }

  const repetitions = state.repetitions + 1;
  let intervalDays: number;
  if (repetitions === 1) {
    intervalDays = grade === "easy" ? 4 : 1;
  } else if (repetitions === 2) {
    intervalDays = grade === "hard" ? 3 : grade === "easy" ? 8 : 6;
  } else {
    const base = Math.max(1, state.intervalDays);
    const factor = grade === "hard" ? 1.2 : grade === "easy" ? ease * 1.3 : ease;
    intervalDays = Math.max(base + 1, base * factor);
  }
  intervalDays = clampInterval(intervalDays);

  return {
    ease,
    intervalDays,
    repetitions,
    lapses: state.lapses,
    dueAt: new Date(now.getTime() + intervalDays * DAY_MS),
    known: intervalDays >= KNOWN_AFTER_DAYS,
    quality,
  };
}

/** Plain-language description of when a card will come back. */
export function describeInterval(result: Pick<ScheduleResult, "intervalDays">): string {
  if (result.intervalDays === 0) return "in 10 minutes";
  if (result.intervalDays === 1) return "tomorrow";
  if (result.intervalDays < 30) return `in ${result.intervalDays} days`;
  const months = Math.round(result.intervalDays / 30);
  return months <= 1 ? "in about a month" : `in about ${months} months`;
}
