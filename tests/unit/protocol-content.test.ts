import { describe, expect, it } from "vitest";
import { allSampleLessons } from "@/content/sample";
import { protocolLessons } from "@/content/sample/lessons-protocols";
import { sampleQuestions } from "@/content/sample/questions";
import { sampleDecks } from "@/content/sample/flashcards";

describe("protocol revision content", () => {
  it("cites at least one web source on every protocol lesson and tells readers to check before use", () => {
    expect(protocolLessons.length).toBeGreaterThanOrEqual(8);
    for (const lesson of protocolLessons) {
      expect(lesson.references.length, lesson.slug).toBeGreaterThan(0);
      for (const ref of lesson.references) expect(ref.url, `${lesson.slug}: ${ref.title}`).toMatch(/^https:\/\//);
      expect(lesson.html, lesson.slug).toContain("Before you rely on this");
      expect(lesson.html, lesson.slug).toContain("Ghana Standard Treatment Guidelines");
    }
  });

  it("seeds the protocol lessons with every other lesson, with unique slugs per subject", () => {
    const keys = allSampleLessons.map((l) => `${l.subject}:${l.slug}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const lesson of protocolLessons) expect(keys).toContain(`${lesson.subject}:${lesson.slug}`);
  });

  it("gives every question a key and an explanation", () => {
    for (const q of sampleQuestions) {
      expect(q.explanation.length, q.stem).toBeGreaterThan(20);
      if (q.type === "short_answer") expect(q.accepted.length, q.stem).toBeGreaterThan(0);
      else expect(q.correct.length, q.stem).toBeGreaterThan(0);
      if (q.type === "single" || q.type === "scenario" || q.type === "true_false") expect(q.correct, q.stem).toHaveLength(1);
    }
  });

  it("includes the protocol flashcard deck", () => {
    const deck = sampleDecks.find((d) => d.slug === "ghana-protocol-essentials");
    expect(deck?.cards.length).toBeGreaterThanOrEqual(15);
  });
});
