import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { appMode, env } from "@/server/env";

/**
 * Private file storage for lesson materials.
 * - Production: a private Supabase Storage bucket, reached only from the
 *   server with the service role key. Files are never public; the app's
 *   download route checks the database (Row Level Security) first.
 * - Demo mode: kept in server memory, like the demo database, and gone when
 *   the server restarts.
 */
export class StorageUnavailableError extends Error {
  constructor() {
    super("File uploads aren't set up on this server yet. An administrator needs to add SUPABASE_SERVICE_ROLE_KEY (see the README).");
  }
}

interface FileStore {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  remove(key: string): Promise<void>;
}

class MemoryStore implements FileStore {
  private files = new Map<string, Uint8Array>();
  async put(key: string, bytes: Uint8Array) {
    this.files.set(key, bytes);
  }
  async get(key: string) {
    return this.files.get(key) ?? null;
  }
  async remove(key: string) {
    this.files.delete(key);
  }
}

class SupabaseStore implements FileStore {
  constructor(private client: SupabaseClient, private bucket: string) {}
  async put(key: string, bytes: Uint8Array, contentType: string) {
    const { error } = await this.client.storage.from(this.bucket).upload(key, bytes, { contentType, upsert: false });
    if (error) throw new Error(`Storage upload failed: ${error.message}`);
  }
  async get(key: string) {
    const { data, error } = await this.client.storage.from(this.bucket).download(key);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  }
  async remove(key: string) {
    const { error } = await this.client.storage.from(this.bucket).remove([key]);
    if (error) throw new Error(`Storage delete failed: ${error.message}`);
  }
}

type GlobalWithStore = typeof globalThis & { __nurseacademyFiles?: FileStore };
const g = globalThis as GlobalWithStore;

export function storageAvailable(): boolean {
  return appMode() === "demo" || Boolean(env.supabaseServiceRoleKey && env.supabaseUrl);
}

export function fileStore(): FileStore {
  if (g.__nurseacademyFiles) return g.__nurseacademyFiles;
  if (appMode() === "demo") {
    g.__nurseacademyFiles = new MemoryStore();
  } else {
    if (!env.supabaseServiceRoleKey || !env.supabaseUrl) throw new StorageUnavailableError();
    const client = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    g.__nurseacademyFiles = new SupabaseStore(client, env.storageBucket);
  }
  return g.__nurseacademyFiles;
}
