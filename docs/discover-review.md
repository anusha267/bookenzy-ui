# Discover: security and code review notes

Reviewed Dec 8, 2026, ahead of the Dec 9 quality gate.

## Injection and XSS

- Reader input (mood, setting, length) reaches Open Library only through `buildQuery`, which
  strips every character that is not a letter, number, space, apostrophe, ampersand or hyphen, so
  no query operators or quotes can be smuggled in. Covered by tests.
- All API text (titles, authors, subjects, descriptions) and all reader input is rendered by
  React as text. No `dangerouslySetInnerHTML` anywhere in the app. Descriptions are whitespace
  collapsed; no HTML is honoured.
- Cover URLs are built from a numeric Open Library cover id only; no user-controlled URL is
  rendered. Work keys are validated against `^/works/[\w-]+$` before a fetch.
- No `eval`, no `Function` constructor, no inline event handlers.

## Data leaving the device

- Open Library (search, works, covers): the vibe words, as the search query. That is the whole
  point of the feature and is said in the UI ("Suggestions come from Open Library").
- Hugging Face CDN: the embedding model file, once, after an explicit tap on "Improve the order".
  The vibe text is embedded on-device; it is never sent to Hugging Face.
- Nothing goes to the Bookenzy backend: the feature needs no account, no token, no new endpoint.

## Request and resource limits

- Search: 1 request per query, 5-minute in-memory cache (50 entries). Descriptions: at most 10
  per search, 3 in flight, cached (200 entries). Result limit capped at 50. Empty queries never
  fetch. The embedding call times out after 60 s and resets the worker.
- The ranking model (about 23 MB) downloads only after an explicit tap, runs in a Web Worker off
  the main thread, and everything caches in memory only; nothing is persisted.

## Dependencies

- `@huggingface/transformers` 4.3.2 added Dec 4 (Apache-2.0). Model Xenova/all-MiniLM-L6-v2
  (Apache-2.0). `npm audit` reports 0 vulnerabilities across the project today.

## Rollout safety

- The flag is build-time only (`VITE_FEATURE_DISCOVER`); there is no runtime switch, so an
  unfinished build can never be enabled by a visitor. The section is lazy-loaded, so while the
  flag is off its code is never fetched.
- Enabled Dec 12, 2026 via the Pages deploy workflow, after the Dec 11 re-gate on merged code
  passed: recall@10 0.292 semantic / 0.292 rule-based baseline on the fixed quality set
  (8 vibes x 3 expected titles, our own labelled judgement, not data). The semantic re-rank is
  neutral over the rating-sorted pool and stays for the grounded explanations, behind the
  explicit AI tap.

## Known hygiene item (not new today)

- Secrets committed in the repos' old history remain an unresolved hygiene issue (noted in the
  Nov 26 audit, backend docs/AUDIT.md). Rotation and history scrubbing are a user/main decision;
  this review changes nothing there. No secrets exist in the frontend codebase today.

## Known limitations (by design, all labelled in the UI)

- Open Library subjects and places are noisy; page counts are medians across editions and marked
  approximate. Our mood/setting/length mappings are our own rules and are labelled as such next
  to the results.
