# bookenzy-ui

Front end for Bookenzy, a reading tracker. React + TypeScript + Tailwind CSS.

**Live demo:** https://anusha267.github.io/bookenzy-ui

## What exists today

A reading shelf with three columns: Want to read, Reading, Finished.

- Add a book (title and author)
- Move a book between shelves
- Rate a book 1 to 5 stars
- Remove a book
- Search millions of books as you type (title) using the free [Open Library](https://openlibrary.org) API, with covers, page counts and year
- Reading stats: books, finished, pages read, average rating
- Filter the shelf by title or author
- Export your shelf as JSON

**Two modes**

- **Demo mode** (default, no account): the shelf is saved in your browser's local storage.
- **Signed in**: register or sign in and your shelf is stored on the [bookenzy-backend](https://github.com/anusha267/bookenzy-backend) API (https://bookenzy-backend.onrender.com), so it follows you across devices. Sessions last one hour; after that you are asked to sign in again.

The API runs on a free tier that sleeps when idle, so the first sign-in or load after a quiet spell can take up to a minute.

## Run it locally

```bash
git clone https://github.com/anusha267/bookenzy-ui.git
cd bookenzy-ui
npm install
npm start      # http://localhost:3000/bookenzy-ui/
npm test       # unit tests (React Testing Library)
npm run build  # production build in build/
```

Point the UI at another API with `VITE_API_URL` (default: the hosted backend above).

Feature flags are build-time env vars and are off by default. `VITE_FEATURE_DISCOVER=true` enables "Find my next read" (in development, not yet visible to users). `src/discover/vibeToFilters.ts` maps a reader's mood, setting and length to structured search filters; every mapping is our own labelled rule (never presented as data) and every subject is checked against the live Open Library API. `src/discover/discoverCache.ts` and `src/discover/workDetails.ts` add a 5-minute search cache and per-work description fetches behind request limits (at most 10 fetches a round, 3 at a time, results cached in memory only). `src/discover/rerank/` adds the in-browser semantic re-rank prototype: a lazy-loaded Web Worker running the quantized (q8, about 23 MB) Xenova/all-MiniLM-L6-v2 model (Apache-2.0) via Transformers.js, pure blending math over cosine similarity and original rank, and a fixed, labelled quality set for the go/no-go gate. `src/discover/explainMatch.ts` builds grounded "why this matches" reasons: each one traces to the book's own Open Library tags, place, page count or rating, a rule that fired, or a computed score, and nothing is claimed without that evidence. `src/discover/ui/DiscoverSection.tsx` is the reader-facing UI: rule-based results first, with the on-device re-rank always behind a second explicit tap (it downloads the model, about 23 MB once). See `docs/discover-perf.md` for measurements and `docs/discover-review.md` for the security and code review notes.

## Deployment

Pushes to `main` build the app and publish it to GitHub Pages through the workflow in `.github/workflows`. `npm run deploy` (gh-pages) also works. The Pages source must be set to "GitHub Actions" in the repository settings.

## Roadmap

- Reading goals and progress tracking
- Recommendations

## Tech

React 18, TypeScript, Tailwind CSS, Create React App.
