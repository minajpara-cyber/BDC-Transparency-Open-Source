/**
 * Site search: the entry shape served by app/search-index.json/route.ts and
 * the matching used by components/SiteSearch.tsx. Client-safe: no data imports.
 */

/** One searchable page. `alt` is another name the entity goes by (matched, not shown). */
export type SearchEntry = { label: string; sub: string; href: string; alt?: string };

export const SEARCH_INDEX_URL = "/search-index.json";

export type PreparedEntry = SearchEntry & { key: string; altKey: string };

/** Lower case, accents and punctuation dropped: "Navigator Acquiror, Inc." → "navigator acquiror inc". */
export function normalizeForSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // combining accents left by NFD
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function prepareIndex(rows: SearchEntry[]): PreparedEntry[] {
  return rows.map((r) => ({
    ...r,
    key: normalizeForSearch(r.label),
    altKey: r.alt ? normalizeForSearch(r.alt) : "",
  }));
}

/** 0 exact name, 1 name starts with the query, 2 a word starts with it, 3 contains it; null = no match. */
function rank(hay: string, needle: string): number | null {
  if (!hay) return null;
  if (hay === needle) return 0;
  if (hay.startsWith(needle)) return 1;
  if (` ${hay}`.includes(` ${needle}`)) return 2;
  if (hay.includes(needle)) return 3;
  return null;
}

/**
 * The best `limit` entries for a query, best match first; ties keep the index
 * order (BDCs, then sponsors, then borrowers by fair value). Queries shorter
 * than two characters return nothing.
 */
export function searchEntries(index: PreparedEntry[], query: string, limit = 8): SearchEntry[] {
  const needle = normalizeForSearch(query);
  if (needle.length < 2) return [];
  const buckets: PreparedEntry[][] = [[], [], [], []];
  for (const e of index) {
    const a = rank(e.key, needle);
    const b = rank(e.altKey, needle);
    const r = a === null ? b : b === null ? a : Math.min(a, b);
    if (r !== null) buckets[r].push(e);
  }
  return buckets.flat().slice(0, limit);
}
