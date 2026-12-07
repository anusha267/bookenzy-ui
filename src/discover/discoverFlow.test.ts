import { vi } from 'vitest';
import { discoverForVibe } from './discoverFlow';
import type { Embedder } from './rerank/embedder';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const doc = (key: string, title: string, extra: any = {}) => ({
  key,
  title,
  author_name: ['A'],
  number_of_pages_median: 200,
  subject: ['cozy mysteries'],
  ...extra,
});

const okSearch = (docs: any[]) =>
  vi.fn(async (url: any) => {
    const u = String(url);
    if (u.includes('/works/')) return { ok: true, status: 200, json: async () => ({ description: 'A nice book.' }) };
    return { ok: true, status: 200, json: async () => ({ numFound: docs.length, docs }) };
  });

const embedderReturning = (embeddings: number[][]): Embedder => ({
  embed: vi.fn(async () => embeddings),
  status: () => 'ready',
  dispose: vi.fn(),
});

describe('discoverForVibe', () => {
  test('empty vibe returns empty results with no network', async () => {
    const f = vi.fn();
    globalThis.fetch = f as any;
    const r = await discoverForVibe({ vibe: {} });
    expect(r).toMatchObject({ items: [], total: 0, semanticUsed: false });
    expect(f).not.toHaveBeenCalled();
  });

  test('without an embedder it returns rule-based results in search order', async () => {
    globalThis.fetch = okSearch([doc('/works/OL1W', 'First'), doc('/works/OL2W', 'Second')]) as any;
    const r = await discoverForVibe({ vibe: { mood: 'cosy' } });
    expect(r.semanticUsed).toBe(false);
    expect(r.fallbackReason).toContain('not requested');
    expect(r.items.map((i) => i.candidate.title)).toEqual(['First', 'Second']);
    expect(r.items[0].semantic).toBeUndefined();
    expect(r.items[0].reasons.some((x) => x.includes("'cosy'"))).toBe(true);
    expect(r.assumptions.length).toBeGreaterThan(0);
  });

  test('with an embedder it re-ranks and reports the semantic score', async () => {
    globalThis.fetch = okSearch([doc('/works/OL1W', 'First'), doc('/works/OL2W', 'Second')]) as any;
    // Second candidate is the semantic match.
    const embedder = embedderReturning([[1, 0], [0, 1], [1, 0]]);
    const r = await discoverForVibe({ vibe: { mood: 'cosy' } }, { embedder });
    expect(r.semanticUsed).toBe(true);
    expect(r.fallbackReason).toBeUndefined();
    expect(r.items[0].candidate.title).toBe('Second');
    expect(r.items[0].semantic).toBeCloseTo(1);
    expect(r.items[0].reasons.some((x) => x.includes('Semantic match score'))).toBe(true);
  });

  test('an embedder failure falls back to rule-based order with a reason', async () => {
    globalThis.fetch = okSearch([doc('/works/OL1W', 'First'), doc('/works/OL2W', 'Second')]) as any;
    const embedder: Embedder = { embed: vi.fn(async () => { throw new Error('Embedding timed out after 60s'); }), status: () => 'loading', dispose: vi.fn() };
    const r = await discoverForVibe({ vibe: { mood: 'cosy' } }, { embedder });
    expect(r.semanticUsed).toBe(false);
    expect(r.fallbackReason).toContain('unavailable');
    expect(r.fallbackReason).toContain('timed out');
    expect(r.items.map((i) => i.candidate.title)).toEqual(['First', 'Second']);
    expect(r.items[0].reasons.some((x) => x.includes('Semantic'))).toBe(false);
  });

  test('an embedding count mismatch falls back instead of crashing', async () => {
    globalThis.fetch = okSearch([doc('/works/OL1W', 'First')]) as any;
    const embedder = embedderReturning([[1, 0]]);
    const r = await discoverForVibe({ vibe: { mood: 'cosy' } }, { embedder });
    expect(r.semanticUsed).toBe(false);
    expect(r.items).toHaveLength(1);
  });

  test('descriptions are fetched only for the top enrichTop results', async () => {
    const docs = Array.from({ length: 6 }, (_, i) => doc(`/works/OL${i}W`, `Book ${i}`));
    globalThis.fetch = okSearch(docs) as any;
    await discoverForVibe({ vibe: { mood: 'cosy' }, limit: 6, enrichTop: 2 });
    const workCalls = (globalThis.fetch as any).mock.calls.filter(([u]: any[]) => String(u).includes('/works/'));
    expect(workCalls).toHaveLength(2);
  });

  test('a search error propagates (no fake empty success)', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })) as any;
    await expect(discoverForVibe({ vibe: { mood: 'cosy' } })).rejects.toThrow('503');
  });
});
