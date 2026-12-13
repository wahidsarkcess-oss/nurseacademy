"use server";

import { z } from "zod";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action-result";
import { collectionSchema, CONTENT_STATUSES, referenceTableSchema, skillSchema } from "@/lib/validation/studio";
import { asCurrentUser } from "@/server/auth/current-user";
import {
  deleteCollection,
  deleteReference,
  deleteSkill,
  saveCollection,
  saveReference,
  saveSkill,
  setCollectionStatus,
  setReferenceStatus,
  setSkillStatus,
} from "@/server/services/library";
import { checkStatus, failure, isFail, refresh, staff } from "@/server/studio-guard";

/** Studio actions for clinical skills, reference tables and platform flashcard collections. */

const id = z.uuid();
const statusSchema = z.enum(CONTENT_STATUSES);

function invalid(issues: z.core.$ZodIssue[], root: string): { ok: false; error: string; fieldErrors: Record<string, string> } {
  return {
    ok: false,
    error: "Check the highlighted fields.",
    fieldErrors: fieldErrorsFrom(issues.map((i) => ({ ...i, path: i.path[0] === root ? i.path.slice(1) : i.path }))),
  };
}

// Clinical skills ------------------------------------------------------------

export async function saveSkillAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ skillId: id.nullable(), skill: skillSchema }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues, "skill");
  if (user.role !== "admin" && !parsed.data.skill.subjectId) {
    return { ok: false, error: "Choose one of your subjects for this skill.", fieldErrors: { subjectId: "Choose one of your subjects." } };
  }
  try {
    const saved = await asCurrentUser((sql) => saveSkill(sql, parsed.data.skillId, parsed.data.skill, user.role === "admin"));
    refresh("/skills");
    return { ok: true, message: parsed.data.skillId ? "Skill saved." : "Skill added as a draft.", data: { id: saved } };
  } catch (err) {
    return failure(err, "The skill couldn't be saved. Please try again.");
  }
}

export async function setSkillStatusAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ skillId: id, status: statusSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid status." };
  const denied = checkStatus(user, parsed.data.status);
  if (denied) return denied;
  try {
    await asCurrentUser((sql) => setSkillStatus(sql, parsed.data.skillId, parsed.data.status));
    refresh("/skills");
    return { ok: true, message: "Status updated." };
  } catch (err) {
    return failure(err, "The status couldn't be changed. Please try again.");
  }
}

export async function deleteSkillAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ skillId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That skill wasn't found." };
  try {
    await asCurrentUser((sql) => deleteSkill(sql, parsed.data.skillId));
    refresh("/skills");
    return { ok: true, message: "Skill deleted." };
  } catch (err) {
    return failure(err, "The skill couldn't be deleted. Please try again.");
  }
}

// Reference tables (administrators only) -------------------------------------

export async function saveReferenceAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await staff();
  if (isFail(user)) return user;
  if (user.role !== "admin") return { ok: false, error: "Only administrators can edit reference tables." };
  const parsed = z.object({ referenceId: id.nullable(), reference: referenceTableSchema }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues, "reference");
  try {
    const saved = await asCurrentUser((sql) => saveReference(sql, parsed.data.referenceId, parsed.data.reference));
    refresh("/references");
    return { ok: true, message: parsed.data.referenceId ? "Table saved." : "Table added as a draft.", data: { id: saved } };
  } catch (err) {
    return failure(err, "The table couldn't be saved. Please try again.");
  }
}

export async function setReferenceStatusAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  if (user.role !== "admin") return { ok: false, error: "Only administrators can edit reference tables." };
  const parsed = z.object({ referenceId: id, status: statusSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid status." };
  try {
    await asCurrentUser((sql) => setReferenceStatus(sql, parsed.data.referenceId, parsed.data.status));
    refresh("/references");
    return { ok: true, message: "Status updated." };
  } catch (err) {
    return failure(err, "The status couldn't be changed. Please try again.");
  }
}

export async function deleteReferenceAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  if (user.role !== "admin") return { ok: false, error: "Only administrators can delete reference tables." };
  const parsed = z.object({ referenceId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That table wasn't found." };
  try {
    await asCurrentUser((sql) => deleteReference(sql, parsed.data.referenceId));
    refresh("/references");
    return { ok: true, message: "Table deleted." };
  } catch (err) {
    return failure(err, "The table couldn't be deleted. Please try again.");
  }
}

// Platform flashcard collections ---------------------------------------------

export async function saveCollectionAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ collectionId: id.nullable(), collection: collectionSchema }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues, "collection");
  try {
    const saved = await asCurrentUser((sql) => saveCollection(sql, parsed.data.collectionId, parsed.data.collection, user.role === "admin"));
    refresh("/flashcards");
    return { ok: true, message: parsed.data.collectionId ? "Collection saved." : "Collection added as a draft.", data: { id: saved } };
  } catch (err) {
    return failure(err, "The collection couldn't be saved. Please try again.");
  }
}

export async function setCollectionStatusAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ collectionId: id, status: statusSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid status." };
  const denied = checkStatus(user, parsed.data.status);
  if (denied) return denied;
  try {
    await asCurrentUser((sql) => setCollectionStatus(sql, parsed.data.collectionId, parsed.data.status));
    refresh("/flashcards");
    return { ok: true, message: "Status updated." };
  } catch (err) {
    return failure(err, "The status couldn't be changed. Please try again.");
  }
}

export async function deleteCollectionAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  if (user.role !== "admin") return { ok: false, error: "Only administrators can delete collections." };
  const parsed = z.object({ collectionId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That collection wasn't found." };
  try {
    await asCurrentUser((sql) => deleteCollection(sql, parsed.data.collectionId));
    refresh("/flashcards");
    return { ok: true, message: "Collection deleted." };
  } catch (err) {
    return failure(err, "The collection couldn't be deleted. Please try again.");
  }
}
