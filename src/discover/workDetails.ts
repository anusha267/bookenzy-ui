/**
 * Per-work details (the description) from Open Library, with a cache and request limits.
 *
 * Search results do not include descriptions, so each one needs a `/works/{key}.json` call.
 * Those calls are expensive, so this module:
 *  - caches answers (including "this work has no description") in a bounded in-memory cache;
 *  - caps how many works one enrichment round fetches (`maxFetches`);
 *  - caps how many requests run at once (`concurrency`);
 *  - treats one work failing as that work having no description for now, never as a batch failure.
 * Failed requests are not cached, so a later round retries them.
 */

import type { Candidate } from './openLibraryDiscover';

export interface DescriptionCache {
  /** undefined = not cached; null = cached "no description"; string = the description. */
  get(key: string): string | null | undefined;
  set(key: string, value: string | null): void;
  readonly size: number;
}

/** Bounded FIFO cache. In-memory only: it never persists anything. */
export function createDescriptionCache(maxEntries = 200): DescriptionCache {
  const map = new Map<string, string | null>();
  return {
    get: (key) => map.get(key),
    set: (key, value) => {
      if (!map.has(key) && map.size >= maxEntries) {
        const oldest = map.keys().next().value;
        if (oldest !== undefined) map.delete(oldest);
      }
      // Re-insert so a touched entry becomes the newest.
      map.delete(key);
      map.set(key, value);
    },
    get size() {
      return map.size;
    },
  };
}

const WORK_KEY = /^\/works\/[\w-]+$/;

const parseDescription = (d: unknown): string | null => {
  const raw = typeof d === 'string' ? d : d && typeof d === 'object' && typeof (d as any).value === 'string' ? (d as any).value : null;
  if (!raw) return null;
  const text = raw.replace(/\s+/g, ' ').trim();
  return text || null;
};

/**
 * Fetch one work's description. Returns null when the work has none or the key is not a work key.
 * Throws on an Open Library or network error, so callers can tell "none" from "unknown".
 */
export async function fetchWorkDescription(key: string, signal?: AbortSignal): Promise<string | null> {
  if (!WORK_KEY.test(key)) return null;
  const res = await fetch(`https://openlibrary.org${key}.json`, { signal });
  if (!res.ok) throw new Error(`Open Library returned ${res.status}`);
  const data = await res.json();
  return parseDescription(data?.description);
}

export interface EnrichOptions {
  /** Max works to fetch per round. The rest are skipped, not failed. Default 10. */
  maxFetches?: number;
  /** Max requests in flight at once. Default 3. */
  concurrency?: number;
  cache?: DescriptionCache;
}

export interface EnrichResult {
  candidates: Candidate[];
  fetched: number;
  fromCache: number;
  skipped: number;
  failed: number;
}

/** Run tasks over items with at most `limit` in flight, preserving input order. */
async function pool<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i]);
    }
  };
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker);
  await Promise.all(workers);
  return results;
}

/**
 * Add descriptions to candidates, in order, within the fetch and concurrency limits.
 * Returns a new array; candidates beyond maxFetches are returned unchanged and counted as skipped.
 */
export async function enrichWithDescriptions(
  candidates: Candidate[],
  options: EnrichOptions = {},
  signal?: AbortSignal,
): Promise<EnrichResult> {
  const maxFetches = options.maxFetches ?? 10;
  const concurrency = options.concurrency ?? 3;
  const cache = options.cache ?? createDescriptionCache();

  const result: Candidate[] = candidates.map((c) => ({ ...c }));
  let fetched = 0;
  let fromCache = 0;
  let skipped = 0;
  let failed = 0;

  const needsFetch: number[] = [];
  for (let i = 0; i < result.length; i++) {
    const cached = cache.get(result[i].key);
    if (cached !== undefined) {
      if (cached !== null) result[i].description = cached;
      fromCache++;
    } else if (needsFetch.length < maxFetches) {
      needsFetch.push(i);
    } else {
      skipped++;
    }
  }

  await pool(needsFetch, concurrency, async (i) => {
    try {
      const description = await fetchWorkDescription(result[i].key, signal);
      // Only successful answers are cached, including "no description".
      cache.set(result[i].key, description);
      if (description !== null) result[i].description = description;
      fetched++;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
      failed++;
    }
  });

  return { candidates: result, fetched, fromCache, skipped, failed };
}
