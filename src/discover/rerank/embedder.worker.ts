/**
 * Web Worker that runs the embedding model off the main thread.
 *
 * Model: Xenova/all-MiniLM-L6-v2 (Apache-2.0), the Transformers.js build of
 * sentence-transformers/all-MiniLM-L6-v2, 384-dimensional embeddings.
 * The q8 (quantized, int8) weights are 22,972,370 bytes, about 23 MB, downloaded once from the
 * Hugging Face CDN on first use and then served from the browser's cache.
 *
 * The pipeline is loaded lazily on the first embed request, so importing this worker costs nothing.
 * Protocol: { id, type: 'embed', texts } in; { id, type: 'result' | 'error' } and
 * { type: 'status', status } out.
 */

import { pipeline } from '@huggingface/transformers';

const MODEL = 'Xenova/all-MiniLM-L6-v2';

let extractor: any = null;

async function getExtractor() {
  if (!extractor) {
    (self as any).postMessage({ type: 'status', status: 'loading' });
    extractor = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });
    (self as any).postMessage({ type: 'status', status: 'ready' });
  }
  return extractor;
}

(self as any).onmessage = async (e: MessageEvent) => {
  const { id, type, texts } = e.data || {};
  if (type !== 'embed' || !Array.isArray(texts)) return;
  try {
    const ext = await getExtractor();
    const out = await ext(texts, { pooling: 'mean', normalize: true });
    const [rows, cols] = out.dims as [number, number];
    const data = out.data as Float32Array;
    const embeddings: number[][] = [];
    for (let i = 0; i < rows; i++) {
      embeddings.push(Array.from(data.slice(i * cols, (i + 1) * cols)));
    }
    (self as any).postMessage({ id, type: 'result', embeddings });
  } catch (err) {
    (self as any).postMessage({ id, type: 'error', message: String((err as Error)?.message || err) });
  }
};
