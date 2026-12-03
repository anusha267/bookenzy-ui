import { vi } from 'vitest';
import { createSearchCache, discoverBooksCached } from './discoverCache';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const okSearch = (numFound = 3) =>
  vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ numFound, docs: [{ key: '/works/OL1W', title: 'T', author_name: ['A'] }] }),
  }));

const filters = { subjects: ['mystery'] };

describe('discoverBooksCached', () => {
  test('serves a repeat search from the cache with no second request', async () => {
    globalThis.fetch = okSearch() as any;
    const cache = createSearchCache();
    const a = await discoverBooksCached(filters, cache);
    const b = await discoverBooksCached(filters, cache);
    expect((globalThis.fetch as any).mock.calls).toHaveLength(1);
    expect(b.total).toBe(a.total);
  });

  test('different filters are different cache entries', async () => {
    globalThis.fetch = okSearch() as any;
    const cache = createSearchCache();
    await discoverBooksCached(filters, cache);
    await discoverBooksCached({ subjects: ['romance'] }, cache);
    await discoverBooksCached({ ...filters, limit: 10 }, cache);
    await discoverBooksCached({ ...filters, sort: 'rating' }, cache);
    expect((globalThis.fetch as any).mock.calls).toHaveLength(4);
  });

  test('expires entries after the TTL', async () => {
    globalThis.fetch = okSearch() as any;
    let t = 1000;
    const cache = createSearchCache({ ttlMs: 60_000, now: () => t });
    await discoverBooksCached(filters, cache);
    t += 59_999;
    await discoverBooksCached(filters, cache);
    expect((globalThis.fetch as any).mock.calls).toHaveLength(1);
    t += 2;
    await discoverBooksCached(filters, cache);
    expect((globalThis.fetch as any).mock.calls).toHaveLength(2);
  });

  test('never caches a failed request', async () => {
    let ok = false;
    globalThis.fetch = vi.fn(async () =>
      ok
        ? { ok: true, status: 200, json: async () => ({ numFound: 1, docs: [] }) }
        : { ok: false, status: 503, json: async () => ({}) },
    ) as any;
    const cache = createSearchCache();
    await expect(discoverBooksCached(filters, cache)).rejects.toThrow('Open Library returned 503');
    ok = true;
    await discoverBooksCached(filters, cache);
    expect((globalThis.fetch as any).mock.calls).toHaveLength(2);
  });

  test('does not cache an empty query', async () => {
    globalThis.fetch = okSearch() as any;
    const cache = createSearchCache();
    const r = await discoverBooksCached({}, cache);
    expect(r.candidates).toEqual([]);
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(cache.size).toBe(0);
  });

  test('evicts the oldest entry when full', async () => {
    const cache = createSearchCache({ maxEntries: 2 });
    cache.set({ subjects: ['a'] }, { total: 1, candidates: [] });
    cache.set({ subjects: ['b'] }, { total: 2, candidates: [] });
    cache.set({ subjects: ['c'] }, { total: 3, candidates: [] });
    expect(cache.get({ subjects: ['a'] })).toBeUndefined();
    expect(cache.get({ subjects: ['b'] })?.total).toBe(2);
    expect(cache.size).toBe(2);
  });

  test('returns copies so a caller cannot corrupt the cache', async () => {
    globalThis.fetch = okSearch() as any;
    const cache = createSearchCache();
    const a = await discoverBooksCached(filters, cache);
    a.candidates[0].title = 'MUTATED';
    const b = await discoverBooksCached(filters, cache);
    expect(b.candidates[0].title).toBe('T');
  });
});
