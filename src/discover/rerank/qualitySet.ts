/**
 * Fixed quality set for the Dec 9 go/no-go gate.
 *
 * These cases are our own editorial judgement, not data: each pairs a vibe with books we
 * consider good answers, and the gate measures how often the re-ranked top results contain
 * them. Matching is on normalized titles (punctuation and case ignored). Keep the set fixed:
 * tuning the model to a changing set proves nothing.
 */

import { vibeToFilters, type VibeInput } from '../vibeToFilters';

export interface QualityCase {
  id: string;
  vibe: VibeInput;
  /** The text embedded as the semantic query. */
  queryText: string;
  /** Books we judge to be good answers, matched by normalized title. */
  expectedTitles: string[];
}

export const QUALITY_SET: QualityCase[] = [
  {
    id: 'cosy-mystery-weekend',
    vibe: { mood: 'cosy mystery', length: 'weekend read' },
    queryText: 'A cosy, gentle mystery, an easy weekend read',
    expectedTitles: ["The No. 1 Ladies' Detective Agency", 'The Thursday Murder Club', 'Agatha Raisin'],
  },
  {
    id: 'spooky-gothic',
    vibe: { mood: 'spooky gothic haunted' },
    queryText: 'A spooky, gothic, haunted story',
    expectedTitles: ['Rebecca', 'The Haunting of Hill House', 'Mexican Gothic'],
  },
  {
    id: 'epic-fantasy-long',
    vibe: { mood: 'magical fantasy', length: 'long' },
    queryText: 'An epic magical fantasy, a long immersive book',
    expectedTitles: ['The Name of the Wind', 'The Way of Kings', 'The Fellowship of the Ring'],
  },
  {
    id: 'funny-witty',
    vibe: { mood: 'funny witty' },
    queryText: 'A funny, witty book that makes you laugh',
    expectedTitles: ['Good Omens', "The Hitchhiker's Guide to the Galaxy", "Bridget Jones's Diary"],
  },
  {
    id: 'romantic-love',
    vibe: { mood: 'romantic love' },
    queryText: 'A romantic love story',
    expectedTitles: ['Pride and Prejudice', 'The Notebook', 'Outlander'],
  },
  {
    id: 'tense-thriller',
    vibe: { mood: 'tense suspenseful thriller' },
    queryText: 'A tense, gripping thriller',
    expectedTitles: ['Gone Girl', 'The Girl with the Dragon Tattoo', 'The Silent Patient'],
  },
  {
    id: 'historical-war',
    vibe: { mood: 'historical' },
    queryText: 'A moving historical novel set during the war',
    expectedTitles: ['All the Light We Cannot See', 'The Book Thief', 'Atonement'],
  },
  {
    id: 'scifi-future',
    vibe: { mood: 'science fiction futuristic' },
    queryText: 'A futuristic science fiction adventure',
    expectedTitles: ['Dune', 'The Martian', "Ender's Game"],
  },
];

export const normaliseTitle = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const titleMatches = (ranked: string, expected: string) => {
  const r = normaliseTitle(ranked);
  const e = normaliseTitle(expected);
  return e.length > 0 && r.includes(e);
};

/** Fraction of expected titles found in the top k ranked titles. */
export function recallAtK(rankedTitles: string[], expectedTitles: string[], k: number): number {
  if (expectedTitles.length === 0) return 0;
  const top = rankedTitles.slice(0, k);
  const found = expectedTitles.filter((e) => top.some((t) => titleMatches(t, e)));
  return found.length / expectedTitles.length;
}

/** 1 / position of the first expected title, 0 when none appears. */
export function reciprocalRank(rankedTitles: string[], expectedTitles: string[]): number {
  const i = rankedTitles.findIndex((t) => expectedTitles.some((e) => titleMatches(t, e)));
  return i === -1 ? 0 : 1 / (i + 1);
}

export interface QualityReport {
  k: number;
  /** Mean recall@k across cases. */
  recall: number;
  /** Mean reciprocal rank across cases. */
  mrr: number;
  perCase: Array<{ id: string; recall: number; rr: number }>;
}

/**
 * Score ranked title lists against the fixed set. `rankedTitlesById` maps case id to the
 * re-ranked candidate titles. Cases with no entry score 0, so a missing run is never hidden.
 */
export function evaluateQuality(rankedTitlesById: Record<string, string[]>, k = 10): QualityReport {
  const perCase = QUALITY_SET.map((c) => {
    const ranked = rankedTitlesById[c.id] ?? [];
    return { id: c.id, recall: recallAtK(ranked, c.expectedTitles, k), rr: reciprocalRank(ranked, c.expectedTitles) };
  });
  const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
  return { k, recall: mean(perCase.map((p) => p.recall)), mrr: mean(perCase.map((p) => p.rr)), perCase };
}

/** Every quality case must still map to a usable filter set, or the gate would test nothing. */
export function qualityCasesResolve(): boolean {
  return QUALITY_SET.every((c) => {
    const q = vibeToFilters(c.vibe).filters;
    return (q.subjects?.length ?? 0) > 0 || !!q.place || q.minPages !== undefined || q.maxPages !== undefined;
  });
}
