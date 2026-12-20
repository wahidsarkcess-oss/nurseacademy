/** Shapes shared by the offline download routes, the sync route and the browser's offline store. */
export type OfflineLesson = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  minutes: number;
  isSample: boolean;
  updatedAt: string;
  subject: { slug: string; title: string };
  module: { title: string };
  html: string;
  keyDefinitions: { term: string; definition: string }[];
  concepts: { title: string; body: string }[];
  theories: { name: string; summary: string }[];
  clinicalApplications: string;
  revisionNotes: string;
  references: { title: string; publisher?: string; url?: string }[];
};

export type OfflineDeck = {
  id: string;
  title: string;
  description: string;
  subjectTitle: string | null;
  isSample: boolean;
  cards: { id: string; front: string; back: string; due: boolean }[];
};

export type OfflineReference = {
  id: string;
  slug: string;
  category: "vital_signs" | "laboratory" | "terminology" | "medication";
  subcategory: string;
  title: string;
  summary: string;
  population: string;
  source: string;
  reviewedOn: string | null;
  caution: string;
  isSample: boolean;
  updatedAt: string;
  entries: { name: string; value: string; unit?: string; note?: string }[];
};

export const OFFLINE_GRADES = ["again", "hard", "good", "easy"] as const;

export type SyncItem =
  | { id: string; kind: "lesson_complete"; lessonId: string; at: string }
  | { id: string; kind: "card_grade"; cardId: string; grade: (typeof OFFLINE_GRADES)[number]; seconds: number; at: string };

/** applied and skipped are done; rejected can never be applied; retry should be sent again later. */
export type SyncResult = { id: string; status: "applied" | "skipped" | "rejected" | "retry"; message?: string };

/** Work saved on a device more than this long ago is not applied. */
export const MAX_OFFLINE_AGE_DAYS = 30;
