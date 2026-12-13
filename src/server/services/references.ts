import "server-only";
import type { Sql } from "@/server/db";

/**
 * Medical reference library. The catalogue (titles and summaries) is visible
 * to every signed-in person; the tables themselves follow Row Level Security.
 */

export type ReferenceCategory = "vital_signs" | "laboratory" | "terminology" | "medication";
export type ReferenceEntry = { name: string; value: string; unit?: string; note?: string };

export type ReferenceListItem = {
  id: string;
  slug: string;
  category: ReferenceCategory;
  subcategory: string;
  title: string;
  summary: string;
  isFree: boolean;
  isSample: boolean;
  locked: boolean;
  /** Entry names and values, for searching. Empty when locked. */
  searchText: string;
};

export type ReferenceDetail = {
  id: string;
  slug: string;
  category: ReferenceCategory;
  subcategory: string;
  title: string;
  summary: string;
  entries: ReferenceEntry[];
  population: string;
  source: string;
  sourceUrl: string | null;
  reviewedOn: string | null;
  caution: string;
  isFree: boolean;
  isSample: boolean;
  updatedAt: string;
};

export type ReferencePage =
  | { kind: "locked"; item: ReferenceListItem }
  | { kind: "open"; reference: ReferenceDetail };

function entriesFrom(v: unknown): ReferenceEntry[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((e): e is Record<string, unknown> => typeof e === "object" && e !== null)
    .filter((e) => typeof e.name === "string" && typeof e.value === "string")
    .map((e) => ({
      name: e.name as string,
      value: e.value as string,
      unit: typeof e.unit === "string" ? e.unit : undefined,
      note: typeof e.note === "string" ? e.note : undefined,
    }));
}

export async function listReferences(sql: Sql): Promise<ReferenceListItem[]> {
  const rows = await sql.query<{
    id: string; slug: string; category: ReferenceCategory; subcategory: string; title: string; summary: string;
    is_free: boolean; is_sample: boolean; locked: boolean; entries: unknown;
  }>(
    `select c.id, c.slug, c.category, c.subcategory, c.title, c.summary, c.is_free, c.is_sample, c.locked, r.entries
     from public.reference_catalogue() c
     left join public.medical_references r on r.id = c.id`,
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    category: r.category,
    subcategory: r.subcategory,
    title: r.title,
    summary: r.summary,
    isFree: r.is_free,
    isSample: r.is_sample,
    locked: r.locked,
    searchText: r.locked ? "" : entriesFrom(r.entries).map((e) => `${e.name} ${e.value} ${e.note ?? ""}`).join(" "),
  }));
}

/** Returns null when no published reference has this slug. */
export async function loadReference(sql: Sql, slug: string): Promise<ReferencePage | null> {
  const [row] = await sql.query<{
    id: string; slug: string; category: ReferenceCategory; subcategory: string; title: string; summary: string;
    entries: unknown; population: string; source: string; source_url: string | null; reviewed_on: string | null;
    caution: string; is_free: boolean; is_sample: boolean; updated_at: string;
  }>(
    `select id, slug, category, subcategory, title, summary, entries, population, source, source_url,
            reviewed_on::text, caution, is_free, is_sample, updated_at::text
     from public.medical_references where slug = $1`,
    [slug],
  );
  if (row) {
    return {
      kind: "open",
      reference: {
        id: row.id,
        slug: row.slug,
        category: row.category,
        subcategory: row.subcategory,
        title: row.title,
        summary: row.summary,
        entries: entriesFrom(row.entries),
        population: row.population,
        source: row.source,
        sourceUrl: row.source_url,
        reviewedOn: row.reviewed_on,
        caution: row.caution,
        isFree: row.is_free,
        isSample: row.is_sample,
        updatedAt: row.updated_at,
      },
    };
  }
  const items = await listReferences(sql);
  const item = items.find((i) => i.slug === slug);
  return item ? { kind: "locked", item } : null;
}
