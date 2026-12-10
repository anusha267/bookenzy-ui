/**
 * Pure re-ranking math for the discover feature. No model code in here: embeddings come in as
 * plain number arrays, so this module is fully testable without downloading anything.
 *
 * The blend combines the semantic score (cosine similarity between the vibe and the candidate)
 * with the candidate's original Open Library rank, so a strong search result is not thrown away
 * by a weak embedding and vice versa.
 */

import type { Candidate } from '../openLibraryDiscover';

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error(`Embedding length mismatch: ${a.length} vs ${b.length}`);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/**
 * The text a candidate is embedded from. Subjects are noisy, so only the first few are used,
 * and descriptions are truncated: long descriptions would drown the title signal.
 */
export function candidateText(c: Candidate, maxDescriptionChars = 500): string {
  const parts = [`${c.title} by ${c.author}`];
  if (c.subjects.length > 0) parts.push(`Subjects: ${c.subjects.slice(0, 5).join(', ')}`);
  if (c.description) {
    const d = c.description.length > maxDescriptionChars ? `${c.description.slice(0, maxDescriptionChars)}...` : c.description;
    parts.push(d);
  }
  return parts.join('. ');
}

export interface ScoredCandidate {
  candidate: Candidate;
  /** Cosine similarity between vibe and candidate, -1..1. */
  semantic: number;
  /** alpha * semantic + (1 - alpha) * original rank score. */
  blended: number;
}

export interface RerankOptions {
  /** Weight on the semantic score; 1 = pure semantic, 0 = original order. Default 0.3: over a
   *  rating-sorted pool, 0.7 shuffled strong results below weaker ones (measured on the fixed
   *  quality set, Dec 9, 2026), while 0.3 keeps recall at parity and lets a strong semantic
   *  match rise past only its immediate neighbours. */
  alpha?: number;
}

/**
 * Blend semantic similarity with original rank. `candidates` must be in their original
 * (Open Library) order and `candidateEmbeddings[i]` must belong to `candidates[i]`.
 * Ties keep the original order.
 */
export function rerank(
  candidates: Candidate[],
  queryEmbedding: number[],
  candidateEmbeddings: number[][],
  { alpha = 0.3 }: RerankOptions = {},
): ScoredCandidate[] {
  if (candidates.length !== candidateEmbeddings.length) {
    throw new Error(`Got ${candidates.length} candidates but ${candidateEmbeddings.length} embeddings`);
  }
  const n = candidates.length;
  const scored = candidates.map((candidate, i) => {
    const semantic = cosineSimilarity(queryEmbedding, candidateEmbeddings[i]);
    const rankScore = n <= 1 ? 1 : 1 - i / (n - 1);
    return { candidate, semantic, blended: alpha * semantic + (1 - alpha) * rankScore, index: i };
  });
  scored.sort((a, b) => b.blended - a.blended || a.index - b.index);
  return scored.map(({ candidate, semantic, blended }) => ({ candidate, semantic, blended }));
}
