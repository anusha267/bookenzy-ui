import { vi } from 'vitest';
import { buildQuery, discoverBooks } from './openLibraryDiscover';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('buildQuery', () => {
  test('combines subject, place and a page range with AND', () => {
    expect(buildQuery({ subjects: ['mystery'], place: 'Ireland', maxPages: 250 })).toBe(
      'subject:mystery AND place:ireland AND number_of_pages_median:[1 TO 250]'
    );
  });
  test('quotes multi-word values and supports open-ended ranges', () => {
    expect(buildQuery({ subjects: ['Science Fiction'], minPages: 300 })).toBe('subject:"science fiction" AND number_of_pages_median:[300 TO *]');
  });
  test('multiple subjects are ORed, and still ANDed with place and pages', () => {
    expect(buildQuery({ subjects: ['suspense fiction', 'thrillers'], place: 'Ireland', maxPages: 250 })).toBe(
      '(subject:"suspense fiction" OR subject:thrillers) AND place:ireland AND number_of_pages_median:[1 TO 250]'
    );
  });
  test('strips query operators and quotes from values', () => {
    expect(buildQuery({ subjects: ['mystery" OR subject:romance', '(x)'] })).toBe('(subject:"mystery or subject romance" OR subject:x)');
  });
  test('ignores invalid page numbers and empty values', () => {
    expect(buildQuery({ subjects: ['  '], place: '!!', minPages: -5, maxPages: 2.5 })).toBe('');
  });
});

describe('discoverBooks', () => {
  const ok = (body: any) => vi.fn(async () => ({ ok: true, status: 200, json: async () => body }));

  test('does not call the network for an empty filter set', async () => {
    const f = vi.fn();
    globalThis.fetch = f as any;
    expect(await discoverBooks({})).toEqual({ total: 0, candidates: [] });
    expect(f).not.toHaveBeenCalled();
  });

  test('sends a fielded query and maps results without inventing missing data', async () => {
    const f = ok({
      numFound: 376,
      docs: [
        { key: '/works/OL1W', title: 'In the Woods', author_name: ['Tana French'], cover_i: 9, first_publish_year: 2007, number_of_pages_median: 578, subject: ['Mystery'], place: ['Dublin', 'Ireland'], ratings_average: 3.9, ratings_count: 20 },
        { key: '/works/OL2W', title: 'Bare' },
      ],
    });
    globalThis.fetch = f as any;
    const r = await discoverBooks({ subjects: ['mystery'], place: 'ireland', limit: 2 });
    const url = new URL(String((f.mock.calls[0] as any[])[0]));
    expect(url.origin + url.pathname).toBe('https://openlibrary.org/search.json');
    expect(url.searchParams.get('q')).toBe('subject:mystery AND place:ireland');
    expect(url.searchParams.get('limit')).toBe('2');
    expect(url.searchParams.get('fields')).toContain('number_of_pages_median');
    expect(r.total).toBe(376);
    expect(r.candidates[0]).toMatchObject({ title: 'In the Woods', author: 'Tana French', pages: 578, places: ['Dublin', 'Ireland'], ratingCount: 20 });
    expect(r.candidates[1]).toEqual({ key: '/works/OL2W', title: 'Bare', author: 'Unknown author', coverId: undefined, year: undefined, pages: undefined, subjects: [], places: [], ratingAverage: undefined, ratingCount: undefined });
  });

  test('caps the limit and can sort by rating', async () => {
    const f = ok({ numFound: 0, docs: [] });
    globalThis.fetch = f as any;
    await discoverBooks({ subjects: ['mystery'], limit: 500, sort: 'rating' });
    const url = new URL(String((f.mock.calls[0] as any[])[0]));
    expect(url.searchParams.get('limit')).toBe('50');
    expect(url.searchParams.get('sort')).toBe('rating');
  });

  test('throws on an Open Library error and passes the abort signal through', async () => {
    const f = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }));
    globalThis.fetch = f as any;
    const c = new AbortController();
    await expect(discoverBooks({ subjects: ['mystery'] }, c.signal)).rejects.toThrow('Open Library returned 503');
    expect((f.mock.calls[0] as any[])[1].signal).toBe(c.signal);
  });
});
