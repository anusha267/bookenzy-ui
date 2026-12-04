import { QUALITY_SET, normaliseTitle, recallAtK, reciprocalRank, evaluateQuality, qualityCasesResolve } from './qualitySet';

describe('QUALITY_SET', () => {
  test('every case has an id, a query and expected titles', () => {
    for (const c of QUALITY_SET) {
      expect(c.id).toBeTruthy();
      expect(c.queryText).toBeTruthy();
      expect(c.expectedTitles.length).toBeGreaterThan(0);
    }
    expect(new Set(QUALITY_SET.map((c) => c.id)).size).toBe(QUALITY_SET.length);
  });

  test('every case still resolves to a usable filter set', () => {
    expect(qualityCasesResolve()).toBe(true);
  });
});

describe('normaliseTitle', () => {
  test('ignores case and punctuation', () => {
    expect(normaliseTitle("The No. 1 Ladies' Detective Agency")).toBe('the no 1 ladies detective agency');
    expect(normaliseTitle('Good Omens!')).toBe('good omens');
  });
});

describe('recallAtK', () => {
  const ranked = ['Gone Girl', 'The Book Thief', 'Dune'];

  test('counts expected titles in the top k, punctuation-insensitively', () => {
    expect(recallAtK(ranked, ['Gone Girl', 'Dune'], 10)).toBe(1);
    expect(recallAtK(ranked, ['Gone Girl', 'Dune'], 1)).toBe(0.5);
  });

  test('matches a longer ranked title containing the expected one', () => {
    expect(recallAtK(['Dune: Deluxe Edition'], ['Dune'], 5)).toBe(1);
  });

  test('empty expectations score 0', () => {
    expect(recallAtK(ranked, [], 10)).toBe(0);
  });
});

describe('reciprocalRank', () => {
  test('is 1 over the position of the first expected title', () => {
    expect(reciprocalRank(['X', 'Dune'], ['Dune'])).toBe(0.5);
    expect(reciprocalRank(['Dune'], ['Dune'])).toBe(1);
    expect(reciprocalRank(['X'], ['Dune'])).toBe(0);
  });
});

describe('evaluateQuality', () => {
  test('averages per-case recall and reciprocal rank', () => {
    const report = evaluateQuality({
      'cosy-mystery-weekend': ['The Thursday Murder Club', 'X'],
      'spooky-gothic': ['X', 'Rebecca'],
    });
    const cosy = report.perCase.find((p) => p.id === 'cosy-mystery-weekend')!;
    expect(cosy.recall).toBeCloseTo(1 / 3);
    expect(cosy.rr).toBe(1);
    const spooky = report.perCase.find((p) => p.id === 'spooky-gothic')!;
    expect(spooky.rr).toBe(0.5);
    expect(report.perCase).toHaveLength(QUALITY_SET.length);
    expect(report.recall).toBeCloseTo((1 / 3 + 1 / 3) / QUALITY_SET.length, 5);
  });

  test('a case with no run scores 0, never hidden', () => {
    const report = evaluateQuality({});
    expect(report.recall).toBe(0);
    expect(report.mrr).toBe(0);
  });
});
