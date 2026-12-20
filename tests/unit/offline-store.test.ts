import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The store runs in the browser; give it the browser globals it relies on.
const storage = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  },
});

const store = await import("@/lib/offline/store");

const lesson = (id: string) => ({
  id,
  slug: "a-lesson",
  title: "A lesson",
  summary: "",
  minutes: 5,
  isSample: true,
  updatedAt: new Date().toISOString(),
  subject: { slug: "s", title: "Subject" },
  module: { title: "Module" },
  html: "<p>x</p>",
  keyDefinitions: [],
  concepts: [],
  theories: [],
  clinicalApplications: "",
  revisionNotes: "",
  references: [],
  savedAt: new Date().toISOString(),
});

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("offline store on the device", () => {
  beforeEach(async () => {
    await store.clearAllOfflineData();
    storage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps each account's copies apart and removes other accounts' copies", async () => {
    store.rememberOfflineUser(A);
    await store.saveLesson(A, lesson("l1"));
    await store.saveLesson(B, lesson("l2"));
    await store.clearOtherAccounts(A);
    expect((await store.listLessons(A)).map((l) => l.id)).toEqual(["l1"]);
    expect(await store.listLessons(B)).toEqual([]);
  });

  it("removes everything when signing out", async () => {
    store.rememberOfflineUser(A);
    await store.saveLesson(A, lesson("l1"));
    await store.enqueue(A, { id: "q1", kind: "lesson_complete", lessonId: A, at: new Date().toISOString() });
    await store.clearAllOfflineData();
    expect(store.offlineUserId()).toBeNull();
    expect(await store.listLessons(A)).toEqual([]);
    expect(await store.listQueue(A)).toEqual([]);
  });

  it("sends queued work in time order and keeps only items the server asks to retry", async () => {
    await store.enqueue(A, { id: "late", kind: "card_grade", cardId: B, grade: "good", seconds: 4, at: "2026-12-13T10:00:00.000Z" });
    await store.enqueue(A, { id: "early", kind: "lesson_complete", lessonId: B, at: "2026-12-13T09:00:00.000Z" });
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { items: { id: string; queuedAt?: string }[] };
      expect(body.items.map((i) => i.id)).toEqual(["early", "late"]);
      expect(body.items.every((i) => i.queuedAt === undefined)).toBe(true);
      return new Response(JSON.stringify({ results: [{ id: "early", status: "applied" }, { id: "late", status: "retry" }] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await store.syncQueue(A);
    expect(result).toEqual({ sent: 1, remaining: 1, failed: false });
    expect((await store.listQueue(A)).map((i) => i.id)).toEqual(["late"]);
  });

  it("keeps queued work when the person is signed out or the network fails", async () => {
    await store.enqueue(A, { id: "q1", kind: "lesson_complete", lessonId: B, at: new Date().toISOString() });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    expect((await store.syncQueue(A)).remaining).toBe(1);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await store.syncQueue(A)).toEqual({ sent: 0, remaining: 1, failed: true });
  });
});

describe("offline reference tables on the device", () => {
  const reference = (id: string) => ({
    id,
    slug: "adult-vital-signs",
    category: "vital_signs" as const,
    subcategory: "Adults",
    title: "Adult vital signs at rest",
    summary: "",
    population: "Adults",
    source: "Sample",
    reviewedOn: null,
    caution: "",
    isSample: true,
    updatedAt: new Date().toISOString(),
    entries: [{ name: "Pulse", value: "60 to 100", unit: "beats/min" }],
    savedAt: new Date().toISOString(),
  });
  const C = "33333333-3333-4333-8333-333333333333";

  it("adds the reference store to a database made by the earlier version, keeping saved lessons", async () => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(`nurseacademy-offline-${C}`, 1);
      req.onupgradeneeded = () => {
        for (const name of ["lessons", "decks", "queue"]) req.result.createObjectStore(name, { keyPath: "id" });
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction("lessons", "readwrite");
        tx.objectStore("lessons").put(lesson("old-lesson"));
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });

    await store.saveReference(C, reference("ref-1"));
    expect((await store.listReferences(C)).map((r) => r.id)).toEqual(["ref-1"]);
    expect((await store.getReference(C, "ref-1"))?.entries[0].value).toBe("60 to 100");
    expect((await store.listLessons(C)).map((l) => l.id)).toEqual(["old-lesson"]);
    await store.deleteReference(C, "ref-1");
    expect(await store.listReferences(C)).toEqual([]);
  });
});
