/**
 * Short-lived cache for discover search results.
 *
 * One search is one HTTP request, but a reader tweaking a vibe back and forth should not hit
 * Open Library every time. Results are kept for `ttlMs` (default 5 minutes) in a bounded
 * in-memory cache. Errors and empty queries are never cached, and nothing is persisted.
 */

import { buildQuery, discoverBooks, type DiscoverFilters, type DiscoverResult } from './openLibraryDiscover';

export interface SearchCacheOptions {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
}

export interface SearchCache {
  get(filters: DiscoverFilters): DiscoverResult | undefined;
  set(filters: DiscoverFilters, value: DiscoverResult): void;
  readonly size: number;
}

const keyOf = (f: DiscoverFilters) => `${buildQuery(f)}|${f.limit ?? 25}|${f.sort ?? 'relevance'}`;

export function createSearchCache({ ttlMs = 5 * 60_000, maxEntries = 50, now = () => Date.now() }: SearchCacheOptions = {}): SearchCache {
  const map = new Map<string, { t: number; value: DiscoverResult }>();
  return {
    get: (filters) => {
      const entry = map.get(keyOf(filters));
      if (!entry) return undefined;
      if (now() - entry.t >= ttlMs) {
        map.delete(keyOf(filters));
        return undefined;
      }
      // Copy so a caller mutating the result can never corrupt the cache.
      return { total: entry.value.total, candidates: entry.value.candidates.map((c) => ({ ...c })) };
    },
    set: (filters, value) => {
      const key = keyOf(filters);
      if (!map.has(key) && map.size >= maxEntries) {
        const oldest = map.keys().next().value;
        if (oldest !== undefined) map.delete(oldest);
      }
      map.delete(key);
      // Copy on store too: the caller keeps the original object from discoverBooks.
      map.set(key, { t: now(), value: { total: value.total, candidates: value.candidates.map((c) => ({ ...c })) } });
    },
    get size() {
      return map.size;
    },
  };
}

/** discoverBooks through the cache. Empty queries and failed requests are never cached. */
export async function discoverBooksCached(
  filters: DiscoverFilters,
  cache: SearchCache,
  signal?: AbortSignal,
): Promise<DiscoverResult> {
  const hit = cache.get(filters);
  if (hit) return hit;
  const result = await discoverBooks(filters, signal);
  if (buildQuery(filters)) cache.set(filters, result);
  return result;
}
