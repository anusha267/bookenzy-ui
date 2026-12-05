import { vibeToFilters, MOOD_RULES, LENGTH_RULES } from './vibeToFilters';
import { buildQuery } from './openLibraryDiscover';

describe('vibeToFilters', () => {
  test('returns empty filters and no assumptions for empty input', () => {
    expect(vibeToFilters({})).toEqual({ filters: {}, assumptions: [], details: { moods: [] } });
    expect(vibeToFilters({ mood: '  ', setting: '', length: ' ' })).toEqual({ filters: {}, assumptions: [], details: { moods: [] } });
  });

  test('maps a mood to subjects with a labelled assumption', () => {
    const r = vibeToFilters({ mood: 'cosy' });
    expect(r.filters.subjects).toEqual(['cozy mysteries']);
    expect(r.assumptions).toHaveLength(1);
    expect(r.assumptions[0]).toContain("Mood 'cosy'");
    expect(r.assumptions[0]).toContain("subject 'cozy mysteries'");
    expect(r.assumptions[0]).toContain('our own rule');
  });

  test('is case and punctuation insensitive', () => {
    const r = vibeToFilters({ mood: 'COSY, a bit Spooky!' });
    expect(r.filters.subjects).toEqual(expect.arrayContaining(['cozy mysteries', 'horror']));
  });

  test('unions subjects from several moods without duplicates', () => {
    const r = vibeToFilters({ mood: 'romantic and funny, very witty' });
    // 'funny' and 'witty' are one rule, so no duplicate subject
    expect(r.filters.subjects).toEqual(expect.arrayContaining(['love stories', 'humorous fiction']));
    expect(new Set(r.filters.subjects).size).toBe(r.filters.subjects!.length);
  });

  test('matches whole words only, not substrings', () => {
    const r = vibeToFilters({ mood: 'darkness lover' });
    // 'dark' must not match 'darkness', 'love' must not match 'lover'
    expect(r.filters.subjects).toBeUndefined();
    expect(r.assumptions[0]).toContain('ignored');
  });

  test('records structured details of what fired', () => {
    const r = vibeToFilters({ mood: 'cosy, spooky', setting: 'in Ireland', length: 'weekend read' });
    expect(r.details.moods).toEqual([
      { keyword: 'cosy', subjects: ['cozy mysteries'] },
      { keyword: 'spooky', subjects: ['horror'] },
    ]);
    expect(r.details.setting).toBe('Ireland');
    expect(r.details.length).toEqual({ keyword: 'weekend read', minPages: undefined, maxPages: 250 });
  });

  test('labels a mood with no rule instead of guessing', () => {
    const r = vibeToFilters({ mood: 'melancholic' });
    expect(r.filters.subjects).toBeUndefined();
    expect(r.assumptions).toEqual(["No rule for mood 'melancholic', so it was ignored."]);
  });

  test('maps a weekend read to at most 250 pages as our own labelled rule', () => {
    const r = vibeToFilters({ length: 'weekend read' });
    expect(r.filters.maxPages).toBe(250);
    expect(r.filters.minPages).toBeUndefined();
    expect(r.assumptions[0]).toContain("'weekend read' means about 250 pages or fewer");
    expect(r.assumptions[0]).toContain('our own rule');
    expect(r.assumptions[0]).toContain('approximate');
  });

  test('maps medium and long lengths to page bounds', () => {
    expect(vibeToFilters({ length: 'medium' }).filters).toEqual({ minPages: 251, maxPages: 500 });
    expect(vibeToFilters({ length: 'something long' }).filters).toEqual({ minPages: 501 });
  });

  test('labels a length with no rule instead of guessing', () => {
    const r = vibeToFilters({ length: 'enormous' });
    expect(r.filters.maxPages).toBeUndefined();
    expect(r.filters.minPages).toBeUndefined();
    expect(r.assumptions[0]).toContain('ignored');
  });

  test('uses the setting as a place tag and strips lead-ins', () => {
    const r = vibeToFilters({ setting: 'set in Ireland' });
    expect(r.filters.place).toBe('Ireland');
    expect(r.assumptions[0]).toContain("Setting 'Ireland' used as the place tag");
  });

  test('ignores an empty setting after cleaning', () => {
    const r = vibeToFilters({ setting: '  in  ' });
    expect(r.filters.place).toBeUndefined();
    expect(r.assumptions).toEqual([]);
  });

  test('combines mood, setting and length into one filter set', () => {
    const r = vibeToFilters({ mood: 'cosy mystery', setting: 'Ireland', length: 'weekend read' });
    expect(r.filters).toEqual({ subjects: expect.arrayContaining(['cozy mysteries']), place: 'Ireland', maxPages: 250 });
    expect(r.assumptions).toHaveLength(3);
  });

  test('feeds straight into buildQuery to make a fielded Open Library query', () => {
    const r = vibeToFilters({ mood: 'cosy', setting: 'in Ireland', length: 'weekend read' });
    expect(buildQuery(r.filters)).toBe('subject:"cozy mysteries" AND place:ireland AND number_of_pages_median:[1 TO 250]');
  });

  test('every mood rule keyword maps to at least one subject', () => {
    for (const rule of MOOD_RULES) {
      expect(rule.subjects.length).toBeGreaterThan(0);
    }
  });

  test('length rules keep min below max', () => {
    for (const rule of LENGTH_RULES) {
      if (rule.minPages !== undefined && rule.maxPages !== undefined) {
        expect(rule.minPages).toBeLessThanOrEqual(rule.maxPages);
      }
    }
  });
});
