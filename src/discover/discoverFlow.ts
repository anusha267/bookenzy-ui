/**
 * The discover flow, end to end, with a built-in non-AI fallback.
 *
 * Pipeline: vibe -> rule-based filters -> cached structured search -> descriptions for the top
 * results -> optional semantic re-rank -> grounded explanations. The semantic step is best
 * effort: when there is no embedder, or the model fails or times out, the flow returns the
 * rule-based results in their original Open Library order and says so. A reader always gets
 * results; the AI layer only ever improves the order.
 */

import { vibeToFilters, type VibeInput } from './vibeToFilters';
import { buildQuery } from './openLibraryDiscover';
import { createSearchCache, discoverBooksCached, type SearchCache } from './discoverCache';
import { createDescriptionCache, enrichWithDescriptions, type DescriptionCache } from './workDetails';
import { rerank, candidateText } from './rerank/rerank';
import type { Embedder } from './rerank/embedder';
import { explainMatch } from './explainMatch';
import type { Candidate } from './openLibraryDiscover';

export interface DiscoverRequest {
  vibe: VibeInput;
  /** Results to fetch from Open Library. Default 25, capped at 50 there. */
  limit?: number;
  /** How many top results get descriptions and embeddings. Default 10. */
  enrichTop?: number;
}

export interface DiscoverItem {
  candidate: Candidate;
  reasons: string[];
  /** Present only when the semantic step ran. */
  semantic?: number;
}

export interface DiscoverResponse {
  items: DiscoverItem[];
  total: number;
  /** true when the semantic re-rank ran; false on the rule-based fallback. */
  semanticUsed: boolean;
  /** Reader-safe reason the semantic step did not run, when it did not. */
  fallbackReason?: string;
  /** The labelled rules that fired, straight from the vibe mapper. */
  assumptions: string[];
}

export interface DiscoverDeps {
  embedder?: Embedder;
  searchCache?: SearchCache;
  descriptionCache?: DescriptionCache;
}

/** The text the semantic query is embedded from: the reader's own words, not our labels. */
const queryText = (vibe: VibeInput) => [vibe.mood, vibe.setting, vibe.length].map((s) => (s ?? '').trim()).filter(Boolean).join('. ');

export async function discoverForVibe(
  request: DiscoverRequest,
  deps: DiscoverDeps = {},
  signal?: AbortSignal,
): Promise<DiscoverResponse> {
  const mapping = vibeToFilters(request.vibe);
  const base = { items: [], total: 0, semanticUsed: false, assumptions: mapping.assumptions };
  if (!buildQuery(mapping.filters)) return base;

  const searchCache = deps.searchCache ?? createSearchCache();
  const { total, candidates } = await discoverBooksCached(
    { ...mapping.filters, limit: request.limit },
    searchCache,
    signal,
  );
  if (candidates.length === 0) return { ...base, total };

  const enrichTop = request.enrichTop ?? 10;
  const descriptionCache = deps.descriptionCache ?? createDescriptionCache();
  const enriched = await enrichWithDescriptions(candidates.slice(0, enrichTop), { maxFetches: enrichTop, cache: descriptionCache }, signal);
  const top = enriched.candidates;

  if (!deps.embedder) {
    // Not asked for semantic ranking: not a fallback, just the rule-based step. No reason needed.
    return {
      ...base,
      total,
      items: top.map((candidate) => ({ candidate, reasons: explainMatch({ mapping, candidate }).reasons })),
    };
  }

  try {
    const texts = [queryText(request.vibe), ...top.map((c) => candidateText(c))];
    const embeddings = await deps.embedder.embed(texts);
    const [queryEmbedding, ...candidateEmbeddings] = embeddings;
    if (!queryEmbedding || candidateEmbeddings.length !== top.length) {
      throw new Error('Embedding count mismatch');
    }
    const ranked = rerank(top, queryEmbedding, candidateEmbeddings);
    return {
      ...base,
      total,
      semanticUsed: true,
      items: ranked.map(({ candidate, semantic }) => ({
        candidate,
        semantic,
        reasons: explainMatch({ mapping, candidate, semantic }).reasons,
      })),
    };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    return {
      ...base,
      total,
      fallbackReason: `The on-device ranking was unavailable (${(err as Error)?.message || 'unknown error'}): showing rule-based results.`,
      items: top.map((candidate) => ({ candidate, reasons: explainMatch({ mapping, candidate }).reasons })),
    };
  }
}
