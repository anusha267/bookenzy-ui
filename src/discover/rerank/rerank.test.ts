import { cosineSimilarity, candidateText, rerank } from './rerank';
import type { Candidate } from '../openLibraryDiscover';

const cand = (title: string, extra: Partial<Candidate> = {}): Candidate => ({
  key: `/works/${title}`,
  title,
  author: 'A',
  subjects: [],
  places: [],
  ...extra,
});

describe('cosineSimilarity', () => {
  test('identical vectors score 1, orthogonal 0, opposite -1', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1);
  });

  test('zero vectors score 0 instead of NaN', () => {
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });

  test('throws on length mismatch', () => {
    expect(() => cosineSimilarity([1], [1, 2])).toThrow('mismatch');
  });
});

describe('candidateText', () => {
  test('combines title, author and the first subjects', () => {
    const text = candidateText(cand('Rebecca', { subjects: ['gothic', 'mystery', 'x', 'y', 'z', 'w'] }));
    expect(text).toContain('Rebecca by A');
    expect(text).toContain('gothic, mystery, x, y, z');
    expect(text).not.toContain(', w');
  });

  test('truncates long descriptions', () => {
    const text = candidateText(cand('T', { description: 'd'.repeat(1000) }), 100);
    expect(text.length).toBeLessThan(200);
    expect(text).toContain('...');
  });
});

describe('rerank', () => {
  const candidates = [cand('A'), cand('B'), cand('C')];
  const query = [1, 0];

  test('alpha 1 is pure semantic order', () => {
    const r = rerank(candidates, query, [[0, 1], [1, 0], [0.5, 0.5]], { alpha: 1 });
    expect(r.map((s) => s.candidate.title)).toEqual(['B', 'C', 'A']);
  });

  test('alpha 0 keeps the original rank order', () => {
    const r = rerank(candidates, query, [[0, 1], [0, -1], [-1, 0]], { alpha: 0 });
    expect(r.map((s) => s.candidate.title)).toEqual(['A', 'B', 'C']);
  });

  test('the blend can promote a strong semantic match over a weak first result', () => {
    // A: semantic 0, rank 1 -> blended 0.3; C: semantic 1, rank 1/3 -> blended 0.7 + 0.3/3
    const r = rerank(candidates, query, [[0, 1], [0.2, 0.8], [1, 0]], { alpha: 0.7 });
    expect(r[0].candidate.title).toBe('C');
    expect(r[0].semantic).toBeCloseTo(1);
    expect(r[0].blended).toBeGreaterThan(r[1].blended);
  });

  test('the default alpha (0.3) lets a strong match rise one place, not leapfrog the pool', () => {
    // Four candidates, last one a perfect semantic match. Rank scores 1, 2/3, 1/3, 0, so the
    // match blends to 0.3: above C (0.7/3) but below B (1.4/3) and A (0.7).
    const r = rerank([cand('A'), cand('B'), cand('C'), cand('D')], query, [[0, 1], [0, 1], [0, 1], [1, 0]]);
    expect(r.map((s) => s.candidate.title)).toEqual(['A', 'B', 'D', 'C']);
    expect(r[2].semantic).toBeCloseTo(1);
  });

  test('ties keep the original order', () => {
    const r = rerank(candidates, query, [[1, 0], [1, 0], [1, 0]], { alpha: 1 });
    expect(r.map((s) => s.candidate.title)).toEqual(['A', 'B', 'C']);
  });

  test('empty input stays empty and mismatched embeddings throw', () => {
    expect(rerank([], query, [])).toEqual([]);
    expect(() => rerank(candidates, query, [[1, 0]])).toThrow('1 embeddings');
  });
});
