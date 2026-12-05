import { explainMatch } from './explainMatch';
import { vibeToFilters } from './vibeToFilters';
import type { Candidate } from './openLibraryDiscover';

const cand = (extra: Partial<Candidate> = {}): Candidate => ({
  key: '/works/OL1W',
  title: 'T',
  author: 'A',
  subjects: [],
  places: [],
  ...extra,
});

describe('explainMatch', () => {
  test('claims a mood match only when the book carries the mapped tag', () => {
    const mapping = vibeToFilters({ mood: 'cosy' });
    const tagged = explainMatch({ mapping, candidate: cand({ subjects: ['Fiction', 'Cozy Mysteries'] }) });
    expect(tagged.reasons).toEqual(["Matches your 'cosy' mood: tagged 'cozy mysteries' on Open Library."]);
    const untagged = explainMatch({ mapping, candidate: cand({ subjects: ['Fiction'] }) });
    expect(untagged.reasons).toEqual([]);
  });

  test('claims a setting only when the book lists the place', () => {
    const mapping = vibeToFilters({ setting: 'in Ireland' });
    const set = explainMatch({ mapping, candidate: cand({ places: ['Dublin', 'Ireland'] }) });
    expect(set.reasons).toEqual(['Set in Ireland, as you asked.']);
    const elsewhere = explainMatch({ mapping, candidate: cand({ places: ['London'] }) });
    expect(elsewhere.reasons).toEqual([]);
  });

  test('claims the length fit only when the known page count fits the fired rule', () => {
    const mapping = vibeToFilters({ length: 'weekend read' });
    const fits = explainMatch({ mapping, candidate: cand({ pages: 240 }) });
    expect(fits.reasons[0]).toContain('240 pages');
    expect(fits.reasons[0]).toContain("'weekend read'");
    expect(fits.reasons[0]).toContain('approximate');
    const tooLong = explainMatch({ mapping, candidate: cand({ pages: 900 }) });
    expect(tooLong.reasons).toEqual([]);
    const unknown = explainMatch({ mapping, candidate: cand() });
    expect(unknown.reasons).toEqual([]);
  });

  test('reports the book rating with a reader count when known', () => {
    const mapping = vibeToFilters({});
    const r = explainMatch({ mapping, candidate: cand({ ratingAverage: 3.94, ratingCount: 231 }) });
    expect(r.reasons).toEqual(['Rated 3.9/5 by 231 readers on Open Library.']);
    const noCount = explainMatch({ mapping, candidate: cand({ ratingAverage: 4.2 }) });
    expect(noCount.reasons).toEqual(['Rated 4.2/5 on Open Library.']);
  });

  test('labels the semantic score as a score, clamped to a percentage', () => {
    const mapping = vibeToFilters({});
    const r = explainMatch({ mapping, candidate: cand(), semantic: 0.823 });
    expect(r.reasons).toEqual(["Semantic match score 82%: how closely the book's text matches your description, by our model."]);
    const clamped = explainMatch({ mapping, candidate: cand(), semantic: 1.4 });
    expect(clamped.reasons[0]).toContain('100%');
    const nan = explainMatch({ mapping, candidate: cand(), semantic: NaN });
    expect(nan.reasons).toEqual([]);
  });

  test('combines every grounded reason in order', () => {
    const mapping = vibeToFilters({ mood: 'cosy', setting: 'Ireland', length: 'weekend read' });
    const r = explainMatch({
      mapping,
      candidate: cand({ subjects: ['cozy mysteries'], places: ['Ireland'], pages: 220, ratingAverage: 4.01, ratingCount: 12 }),
      semantic: 0.9,
    });
    expect(r.reasons).toHaveLength(5);
    expect(r.reasons[0]).toContain("'cosy'");
    expect(r.reasons[1]).toContain('Ireland');
    expect(r.reasons[2]).toContain('220 pages');
    expect(r.reasons[3]).toContain('Rated');
    expect(r.reasons[4]).toContain('Semantic match score');
  });

  test('a mood that fired but is not on the book is not claimed', () => {
    const mapping = vibeToFilters({ mood: 'spooky' });
    const r = explainMatch({ mapping, candidate: cand({ subjects: ['Romance'] }) });
    expect(r.reasons).toEqual([]);
  });
});
