import type { OfflineDeck, OfflineLesson, OfflineReference, SyncItem } from "./types";

/**
 * The device's offline copies, kept in IndexedDB, one database per account.
 * Holds study content the person chose to save and the work they did while
 * offline. It never holds passwords, tokens, notes or exam answer keys, and it
 * is deleted when the person signs out or another account signs in.
 */
const PREFIX = "nurseacademy-offline-";
const USER_KEY = "na-offline-user";
// Version 2 added reference tables. Opening an older database adds the new store and keeps the rest.
const DB_VERSION = 2;
const STORES = ["lessons", "decks", "references", "queue"] as const;
type StoreName = (typeof STORES)[number];

export type SavedLesson = OfflineLesson & { savedAt: string; completedOffline?: boolean };
export type SavedDeck = OfflineDeck & { savedAt: string };
export type SavedReference = OfflineReference & { savedAt: string };
export type QueuedItem = SyncItem & { queuedAt: string };

export function offlineSupported(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

export function rememberOfflineUser(userId: string): void {
  try {
    localStorage.setItem(USER_KEY, userId);
  } catch {
    /* storage may be disabled */
  }
}

export function offlineUserId(): string | null {
  try {
    return localStorage.getItem(USER_KEY);
  } catch {
    return null;
  }
}

function openDb(userId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PREFIX + userId, DB_VERSION);
    req.onupgradeneeded = () => {
      for (const name of STORES) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(userId: string, store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb(userId);
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      let result: T | undefined;
      if (req) req.onsuccess = () => (result = req.result);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const all = <T,>(userId: string, store: StoreName) => run<T[]>(userId, store, "readonly", (s) => s.getAll() as IDBRequest<T[]>).then((r) => r ?? []);
const one = <T,>(userId: string, store: StoreName, id: string) => run<T>(userId, store, "readonly", (s) => s.get(id) as IDBRequest<T>);
const put = (userId: string, store: StoreName, value: unknown) => run(userId, store, "readwrite", (s) => s.put(value)).then(() => undefined);
const remove = (userId: string, store: StoreName, id: string) => run(userId, store, "readwrite", (s) => s.delete(id)).then(() => undefined);

export const listLessons = (userId: string) => all<SavedLesson>(userId, "lessons");
export const getLesson = (userId: string, id: string) => one<SavedLesson>(userId, "lessons", id);
export const saveLesson = (userId: string, lesson: SavedLesson) => put(userId, "lessons", lesson);
export const deleteLesson = (userId: string, id: string) => remove(userId, "lessons", id);

export const listDecks = (userId: string) => all<SavedDeck>(userId, "decks");
export const getDeck = (userId: string, id: string) => one<SavedDeck>(userId, "decks", id);
export const saveDeck = (userId: string, deck: SavedDeck) => put(userId, "decks", deck);
export const deleteDeck = (userId: string, id: string) => remove(userId, "decks", id);

export const listReferences = (userId: string) => all<SavedReference>(userId, "references");
export const getReference = (userId: string, id: string) => one<SavedReference>(userId, "references", id);
export const saveReference = (userId: string, reference: SavedReference) => put(userId, "references", reference);
export const deleteReference = (userId: string, id: string) => remove(userId, "references", id);

export const listQueue = (userId: string) => all<QueuedItem>(userId, "queue").then((items) => items.sort((a, b) => a.at.localeCompare(b.at)));
export const enqueue = (userId: string, item: SyncItem) => put(userId, "queue", { ...item, queuedAt: new Date().toISOString() });
export async function dequeue(userId: string, ids: string[]): Promise<void> {
  for (const id of ids) await remove(userId, "queue", id);
}

function toSyncItem(item: QueuedItem): SyncItem {
  return item.kind === "lesson_complete"
    ? { id: item.id, kind: item.kind, lessonId: item.lessonId, at: item.at }
    : { id: item.id, kind: item.kind, cardId: item.cardId, grade: item.grade, seconds: item.seconds, at: item.at };
}

export function newItemId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

async function offlineDbNames(): Promise<string[]> {
  const known = offlineUserId();
  const names = new Set<string>(known ? [PREFIX + known] : []);
  if (typeof indexedDB.databases === "function") {
    for (const db of await indexedDB.databases()) if (db.name?.startsWith(PREFIX)) names.add(db.name);
  }
  return [...names];
}

/** Removes offline data that belongs to any other account on this device. */
export async function clearOtherAccounts(userId: string): Promise<void> {
  if (!offlineSupported()) return;
  for (const name of await offlineDbNames()) if (name !== PREFIX + userId) await deleteDb(name);
}

/** Removes every offline copy on this device. Used when signing out. */
export async function clearAllOfflineData(): Promise<void> {
  if (!offlineSupported()) return;
  for (const name of await offlineDbNames()) await deleteDb(name);
  try {
    localStorage.removeItem(USER_KEY);
  } catch {
    /* ignore */
  }
}

/** Sends queued offline work to the server. Returns how many items are still waiting. */
export async function syncQueue(userId: string): Promise<{ sent: number; remaining: number; failed: boolean }> {
  const items = await listQueue(userId);
  if (items.length === 0) return { sent: 0, remaining: 0, failed: false };
  let sent = 0;
  for (let i = 0; i < items.length; i += 100) {
    const batch = items.slice(i, i + 100);
    let res: Response;
    try {
      res = await fetch("/api/offline/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: batch.map(toSyncItem) }),
        credentials: "same-origin",
      });
    } catch {
      return { sent, remaining: (await listQueue(userId)).length, failed: true };
    }
    if (res.status === 401) return { sent, remaining: (await listQueue(userId)).length, failed: true };
    if (!res.ok) {
      // A request the server can never accept (for example a malformed item) must not block the rest forever.
      if (res.status === 400) await dequeue(userId, batch.map((b) => b.id));
      return { sent, remaining: (await listQueue(userId)).length, failed: true };
    }
    const { results } = (await res.json()) as { results: { id: string; status: string }[] };
    const done = results.filter((r) => r.status !== "retry").map((r) => r.id);
    await dequeue(userId, done);
    sent += done.length;
  }
  return { sent, remaining: (await listQueue(userId)).length, failed: false };
}
