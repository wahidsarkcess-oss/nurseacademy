"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action-result";
import { GRADES } from "@/lib/srs";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { rateLimit } from "@/server/security/rate-limit";
import {
  addCards,
  createDeck,
  deleteCard,
  deleteDeck,
  FlashcardError,
  gradeCard,
  parseCardText,
  resetDeckProgress,
  updateCard,
  updateDeck,
  type GradeOutcome,
} from "@/server/services/flashcards";

const id = z.uuid();

const deckSchema = z.object({
  title: z.string().trim().min(1, "Give the deck a title.").max(160, "Keep the title under 160 characters."),
  description: z.string().trim().max(1000, "Keep the description under 1,000 characters."),
  subjectId: z.uuid().nullable(),
});

const cardSchema = z.object({
  front: z.string().trim().min(1, "Write the question or prompt.").max(2000, "Keep the front under 2,000 characters."),
  back: z.string().trim().min(1, "Write the answer.").max(4000, "Keep the back under 4,000 characters."),
});

function failure(err: unknown, fallback: string): { ok: false; error: string } {
  if (err instanceof FlashcardError) return { ok: false, error: err.message };
  console.error(fallback, err);
  return { ok: false, error: fallback };
}

function revalidateDeck(deckId?: string) {
  revalidatePath("/flashcards");
  if (deckId) revalidatePath(`/flashcards/${deckId}`);
}

/** Records how the student rated a card and schedules its next review. */
export async function gradeCardAction(input: unknown): Promise<ActionResult<GradeOutcome>> {
  const user = await requireUser();
  const parsed = z
    .object({ cardId: id, grade: z.enum(GRADES), seconds: z.number().int().min(0).max(86_400).optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "That rating was not valid." };
  if (!(await rateLimit(`flashcards:grade:${user.id}`, 600, 600))) return { ok: false, error: "You are reviewing very quickly. Take a short break and try again." };
  try {
    const data = await asCurrentUser((sql) => gradeCard(sql, user.id, parsed.data.cardId, parsed.data.grade, parsed.data.seconds ?? 0));
    return { ok: true, data: data ?? undefined };
  } catch (err) {
    return failure(err, "Your rating could not be saved. Please try again.");
  }
}

export async function createDeckAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const parsed = deckSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the deck details.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  if (!(await rateLimit(`flashcards:edit:${user.id}`, 120, 600))) return { ok: false, error: "Too many changes in a short time. Please wait a moment." };
  try {
    const deckId = await asCurrentUser((sql) => createDeck(sql, user.id, parsed.data));
    revalidateDeck();
    return { ok: true, message: "Deck created.", data: { id: deckId } };
  } catch (err) {
    return failure(err, "The deck could not be created. Please try again.");
  }
}

export async function updateDeckAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = deckSchema.extend({ deckId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the deck details.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  try {
    const { deckId, ...rest } = parsed.data;
    await asCurrentUser((sql) => updateDeck(sql, user.id, deckId, rest));
    revalidateDeck(deckId);
    return { ok: true, message: "Deck saved." };
  } catch (err) {
    return failure(err, "The deck could not be saved. Please try again.");
  }
}

export async function deleteDeckAction(deckId: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = id.safeParse(deckId);
  if (!parsed.success) return { ok: false, error: "That deck was not found." };
  try {
    await asCurrentUser((sql) => deleteDeck(sql, user.id, parsed.data));
    revalidateDeck();
    return { ok: true, message: "Deck deleted." };
  } catch (err) {
    return failure(err, "The deck could not be deleted. Please try again.");
  }
}

export async function addCardAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = cardSchema.extend({ deckId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the card.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  if (!(await rateLimit(`flashcards:edit:${user.id}`, 120, 600))) return { ok: false, error: "Too many changes in a short time. Please wait a moment." };
  try {
    const { deckId, front, back } = parsed.data;
    await asCurrentUser((sql) => addCards(sql, user.id, deckId, [{ front, back }]));
    revalidateDeck(deckId);
    return { ok: true, message: "Card added." };
  } catch (err) {
    return failure(err, "The card could not be added. Please try again.");
  }
}

export async function importCardsAction(input: unknown): Promise<ActionResult<{ added: number; skipped: number[] }>> {
  const user = await requireUser();
  const parsed = z.object({ deckId: id, text: z.string().max(200_000, "Paste fewer cards at a time.") }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the pasted cards.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const { cards, skipped } = parseCardText(parsed.data.text);
  if (cards.length === 0) {
    return { ok: false, error: "No cards found. Put one card on each line, with the front and back separated by a tab, ' | ' or ' :: '." };
  }
  if (cards.length > 500) return { ok: false, error: "Paste up to 500 cards at a time." };
  if (!(await rateLimit(`flashcards:import:${user.id}`, 20, 600))) return { ok: false, error: "Too many imports in a short time. Please wait a moment." };
  try {
    const added = await asCurrentUser((sql) => addCards(sql, user.id, parsed.data.deckId, cards));
    revalidateDeck(parsed.data.deckId);
    const note = skipped.length ? ` ${skipped.length} line${skipped.length === 1 ? "" : "s"} could not be read.` : "";
    return { ok: true, message: `${added} card${added === 1 ? "" : "s"} added.${note}`, data: { added, skipped } };
  } catch (err) {
    return failure(err, "The cards could not be added. Please try again.");
  }
}

export async function updateCardAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = cardSchema.extend({ cardId: id, deckId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the card.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  try {
    const { cardId, deckId, front, back } = parsed.data;
    await asCurrentUser((sql) => updateCard(sql, user.id, cardId, { front, back }));
    revalidateDeck(deckId);
    return { ok: true, message: "Card saved." };
  } catch (err) {
    return failure(err, "The card could not be saved. Please try again.");
  }
}

export async function deleteCardAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z.object({ cardId: id, deckId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That card was not found." };
  try {
    await asCurrentUser((sql) => deleteCard(sql, user.id, parsed.data.cardId));
    revalidateDeck(parsed.data.deckId);
    return { ok: true, message: "Card deleted." };
  } catch (err) {
    return failure(err, "The card could not be deleted. Please try again.");
  }
}

export async function resetDeckProgressAction(deckId: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = id.safeParse(deckId);
  if (!parsed.success) return { ok: false, error: "That deck was not found." };
  try {
    const n = await asCurrentUser((sql) => resetDeckProgress(sql, user.id, parsed.data));
    revalidateDeck(parsed.data);
    return { ok: true, message: n ? "Your progress on this deck has been cleared." : "There was no progress to clear." };
  } catch (err) {
    return failure(err, "Your progress could not be cleared. Please try again.");
  }
}
