import { useRef, useState } from 'react';
import { discoverForVibe, type DiscoverResponse } from '../discoverFlow';
import { createEmbedder, type Embedder } from '../rerank/embedder';

/**
 * "Find my next read": the discover UI. Always rule-based first; the semantic re-rank runs only
 * after a second explicit tap, because it downloads the embedding model (about 23 MB once).
 * Rendered only when the build-time flag VITE_FEATURE_DISCOVER is on.
 */

interface Props {
  /** Injectable for tests; defaults to the real flow. */
  runDiscover?: typeof discoverForVibe;
  /** Injectable for tests; defaults to the real lazy worker embedder. */
  makeEmbedder?: () => Embedder;
}

type Status = 'idle' | 'searching' | 'enhancing' | 'done' | 'error';

const coverUrl = (coverId: number) => `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`;

export default function DiscoverSection({ runDiscover = discoverForVibe, makeEmbedder = () => createEmbedder() }: Props) {
  const [mood, setMood] = useState('');
  const [setting, setSetting] = useState('');
  const [length, setLength] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [response, setResponse] = useState<DiscoverResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const embedderRef = useRef<Embedder | null>(null);

  const search = async (withSemantic: boolean) => {
    const vibe = { mood, setting, length };
    setErrorMessage('');
    if (![mood, setting, length].some((s) => s.trim())) {
      setStatus('error');
      setErrorMessage('Tell me a mood, a setting or a length first.');
      return;
    }
    setStatus(withSemantic ? 'enhancing' : 'searching');
    try {
      const deps = withSemantic ? { embedder: (embedderRef.current ??= makeEmbedder()) } : {};
      const r = await runDiscover({ vibe }, deps);
      setResponse(r);
      setStatus('done');
    } catch (err) {
      setStatus('error');
      setErrorMessage(`Search failed: ${(err as Error)?.message || 'unknown error'}. Please try again.`);
    }
  };

  const busy = status === 'searching' || status === 'enhancing';

  return (
    <section aria-labelledby="discover-heading" className="mb-6 rounded border border-indigo-200 bg-white p-4">
      <h2 id="discover-heading" className="mb-2 text-xl font-semibold">
        Find my next read
      </h2>
      <p className="mb-3 text-sm text-slate-600">
        Describe what you feel like reading. Suggestions come from Open Library, a free public catalogue.
      </p>
      <form
        className="mb-3 grid gap-2 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          void search(false);
        }}
      >
        <label className="text-sm">
          <span className="mb-1 block font-medium">Mood</span>
          <input
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            placeholder="cosy, spooky, funny"
            className="w-full rounded border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Setting</span>
          <input
            value={setting}
            onChange={(e) => setSetting(e.target.value)}
            placeholder="Ireland, Tokyo"
            className="w-full rounded border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Length</span>
          <input
            value={length}
            onChange={(e) => setLength(e.target.value)}
            placeholder="weekend read, long"
            className="w-full rounded border border-slate-300 px-3 py-2"
          />
        </label>
        <div className="sm:col-span-3">
          <button type="submit" disabled={busy} className="rounded bg-indigo-700 px-4 py-2 text-white hover:bg-indigo-800 disabled:opacity-50">
            Find books
          </button>
        </div>
      </form>

      <div aria-live="polite" className="text-sm">
        {status === 'searching' && <p>Searching Open Library…</p>}
        {status === 'enhancing' && (
          <p>
            Improving the order on this device. The first run downloads the ranking model (about 23 MB, then it is cached by your
            browser)…
          </p>
        )}
        {status === 'error' && (
          <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-red-700">
            {errorMessage}
          </p>
        )}
      </div>

      {response && (
        <>
          {response.assumptions.length > 0 && (
            <ul aria-label="How your words were read" className="mb-3 list-disc pl-5 text-sm text-slate-600">
              {response.assumptions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
          {response.fallbackReason && (
            <p className="mb-3 rounded border border-amber-300 bg-amber-50 p-2 text-sm">{response.fallbackReason}</p>
          )}
          {response.items.length === 0 ? (
            <p className="text-sm">No books matched. Try a different mood or drop a filter.</p>
          ) : (
            <>
              {!response.semanticUsed && !response.fallbackReason && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void search(true)}
                  className="mb-3 rounded border border-indigo-700 px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                >
                  Improve the order on this device (downloads the ranking model once, about 23 MB)
                </button>
              )}
              <ol className="grid gap-3 sm:grid-cols-2">
                {response.items.map((item) => (
                  <li key={item.candidate.key} className="flex gap-3 rounded border border-slate-200 p-3">
                    {item.candidate.coverId !== undefined && (
                      <img src={coverUrl(item.candidate.coverId)} alt="" className="h-24 w-16 rounded object-cover" loading="lazy" />
                    )}
                    <div className="text-sm">
                      <p className="font-medium">
                        {item.candidate.title}
                        {item.candidate.year ? ` (${item.candidate.year})` : ''}
                      </p>
                      <p className="text-slate-600">{item.candidate.author}</p>
                      {item.candidate.pages ? <p className="text-slate-600">About {item.candidate.pages} pages</p> : null}
                      {item.reasons.length > 0 && (
                        <ul className="mt-1 list-disc pl-4 text-slate-600">
                          {item.reasons.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
    </section>
  );
}
