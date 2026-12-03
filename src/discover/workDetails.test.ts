import { vi } from 'vitest';
import { createDescriptionCache, fetchWorkDescription, enrichWithDescriptions } from './workDetails';
import type { Candidate } from './openLibraryDiscover';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const cand = (key: string, title = key): Candidate => ({
  key,
  title,
  author: 'A',
  subjects: [],
  places: [],
});

const okJson = (body: any) => vi.fn(async () => ({ ok: true, status: 200, json: async () => body }));

describe('fetchWorkDescription', () => {
  test('parses a plain-string description', async () => {
    globalThis.fetch = okJson({ description: 'A  cosy   tale.' }) as any;
    expect(await fetchWorkDescription('/works/OL1W')).toBe('A cosy tale.');
    const url = String((globalThis.fetch as any).mock.calls[0][0]);
    expect(url).toBe('https://openlibrary.org/works/OL1W.json');
  });

  test('parses the { value } object form', async () => {
    globalThis.fetch = okJson({ description: { type: '/type/text', value: 'Object form.' } }) as any;
    expect(await fetchWorkDescription('/works/OL1W')).toBe('Object form.');
  });

  test('returns null when the work has no description', async () => {
    globalThis.fetch = okJson({ title: 'No description here' }) as any;
    expect(await fetchWorkDescription('/works/OL1W')).toBeNull();
  });

  test('refuses a non-work key without calling the network', async () => {
    const f = vi.fn();
    globalThis.fetch = f as any;
    expect(await fetchWorkDescription('../../etc/passwd')).toBeNull();
    expect(await fetchWorkDescription('/books/OL1M')).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  test('throws on an Open Library error and passes the abort signal through', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })) as any;
    const c = new AbortController();
    await expect(fetchWorkDescription('/works/OL1W', c.signal)).rejects.toThrow('Open Library returned 404');
    expect((globalThis.fetch as any).mock.calls[0][1].signal).toBe(c.signal);
  });
});

describe('createDescriptionCache', () => {
  test('distinguishes a miss from a cached "no description"', () => {
    const cache = createDescriptionCache();
    expect(cache.get('/works/OL1W')).toBeUndefined();
    cache.set('/works/OL1W', null);
    expect(cache.get('/works/OL1W')).toBeNull();
    cache.set('/works/OL2W', 'text');
    expect(cache.get('/works/OL2W')).toBe('text');
  });

  test('evicts the oldest entry when full', () => {
    const cache = createDescriptionCache(2);
    cache.set('a', '1');
    cache.set('b', '2');
    cache.set('c', '3');
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe('2');
    expect(cache.get('c')).toBe('3');
    expect(cache.size).toBe(2);
  });
});

describe('enrichWithDescriptions', () => {
  test('fills descriptions in order and returns a new array', async () => {
    globalThis.fetch = okJson({ description: 'Nice book.' }) as any;
    const input = [cand('/works/OL1W'), cand('/works/OL2W')];
    const r = await enrichWithDescriptions(input);
    expect(r).toMatchObject({ fetched: 2, fromCache: 0, skipped: 0, failed: 0 });
    expect(r.candidates[0].description).toBe('Nice book.');
    expect(input[0].description).toBeUndefined();
  });

  test('caps fetches at maxFetches and skips the rest', async () => {
    globalThis.fetch = okJson({ description: 'x' }) as any;
    const input = Array.from({ length: 6 }, (_, i) => cand(`/works/OL${i}W`));
    const r = await enrichWithDescriptions(input, { maxFetches: 2 });
    expect((globalThis.fetch as any).mock.calls).toHaveLength(2);
    expect(r).toMatchObject({ fetched: 2, skipped: 4 });
    expect(r.candidates[0].description).toBe('x');
    expect(r.candidates[2].description).toBeUndefined();
  });

  test('never exceeds the concurrency limit', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    globalThis.fetch = vi.fn(async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((res) => setTimeout(res, 10));
      inFlight--;
      return { ok: true, status: 200, json: async () => ({ description: 'x' }) };
    }) as any;
    const input = Array.from({ length: 8 }, (_, i) => cand(`/works/OL${i}W`));
    await enrichWithDescriptions(input, { concurrency: 3 });
    expect(maxInFlight).toBeLessThanOrEqual(3);
  });

  test('serves a repeat round from the cache with no network calls', async () => {
    globalThis.fetch = okJson({ description: 'cached' }) as any;
    const cache = createDescriptionCache();
    const input = [cand('/works/OL1W'), cand('/works/OL2W')];
    await enrichWithDescriptions(input, { cache });
    expect((globalThis.fetch as any).mock.calls).toHaveLength(2);
    const r = await enrichWithDescriptions(input, { cache });
    expect((globalThis.fetch as any).mock.calls).toHaveLength(2);
    expect(r).toMatchObject({ fetched: 0, fromCache: 2 });
    expect(r.candidates[0].description).toBe('cached');
  });

  test('caches "no description" too', async () => {
    globalThis.fetch = okJson({}) as any;
    const cache = createDescriptionCache();
    const input = [cand('/works/OL1W')];
    await enrichWithDescriptions(input, { cache });
    const r = await enrichWithDescriptions(input, { cache });
    expect((globalThis.fetch as any).mock.calls).toHaveLength(1);
    expect(r.candidates[0].description).toBeUndefined();
  });

  test('one failing work does not fail the batch and is not cached', async () => {
    let calls = 0;
    globalThis.fetch = vi.fn(async () => {
      calls++;
      if (calls === 1) return { ok: false, status: 500, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ description: 'fine' }) };
    }) as any;
    const cache = createDescriptionCache();
    const input = [cand('/works/OL1W'), cand('/works/OL2W')];
    const r = await enrichWithDescriptions(input, { cache });
    expect(r).toMatchObject({ fetched: 1, failed: 1 });
    expect(r.candidates[0].description).toBeUndefined();
    expect(r.candidates[1].description).toBe('fine');
    expect(cache.get('/works/OL1W')).toBeUndefined();
    expect(cache.get('/works/OL2W')).toBe('fine');
  });

  test('rethrows abort so a cancelled round stops', async () => {
    globalThis.fetch = vi.fn(async () => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    }) as any;
    await expect(enrichWithDescriptions([cand('/works/OL1W')])).rejects.toThrow('aborted');
  });
});
