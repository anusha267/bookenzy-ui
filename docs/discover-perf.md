# Discover: performance and mobile notes

Measured Dec 7, 2026 on the production build (`npm run build`, Vite 8).

## Initial page load is unaffected

- Main bundle: `index-*.js` 158.42 kB (51.44 kB gzip), CSS 9.40 kB (2.83 kB gzip). Identical bytes
  before and after the discover modules landed: nothing in `src/discover/` is imported by the app
  yet, so it is tree-shaken out of the build entirely.
- When the feature ships, the embedding model and its runtime live in a separate Web Worker chunk
  that is only constructed on the first "find my next read" request. Until then: zero cost.

## The model, once requested

- Xenova/all-MiniLM-L6-v2, q8 quantized weights: 22,972,370 bytes (about 23 MB), verified against
  the Hugging Face API Dec 4, 2026. Downloaded once from the Hugging Face CDN, then served from
  the browser's cache.
- On a slow connection that download dominates. The embedder rejects a stuck call after 60 s
  (configurable) and resets the worker, and the discover flow then falls back to rule-based
  results instead of waiting forever. There is no progress bar yet; flagged for the UI step.
- Inference runs off the main thread in the worker, so the page stays responsive while it runs.
  No claim is made about offline use: the first load needs the network.

## Request limits (Open Library is a free public API)

- Search: 1 request per query, results cached in memory for 5 minutes (bounded at 50 entries).
- Descriptions: at most 10 per search (top 10 results), at most 3 in flight, cached in memory
  (200 entries), failures not cached. Embeddings are computed for the same top 10.
- Result limit capped at 50 per search. Empty queries never hit the network.

## Fallback behaviour

- No embedder configured, model download fails, worker error, timeout, or an embedding count
  mismatch: results return in the original Open Library order with `semanticUsed: false` and a
  reader-safe reason. A search error itself still propagates; an empty result list is shown as
  empty, never faked.

## Small screens

- No discover UI exists yet. The UI step (Dec 8) must verify layout at mobile widths, keep the
  23 MB download behind an explicit tap (never automatic on page load), and show the loading and
  fallback states.
