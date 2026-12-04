/**
 * Lazy client for the embedding worker.
 *
 * Nothing is constructed, downloaded or run until the first `embed` call: the worker is created
 * on demand, the model loads inside it (about 23 MB once, then from the browser cache), and
 * `dispose` terminates the worker. A factory can be injected for tests or non-worker runtimes.
 */

export interface Embedder {
  /** Embed texts in the worker. One call per batch; order is preserved. */
  embed(texts: string[]): Promise<number[][]>;
  /** 'idle' before first use, 'loading' while the model downloads, 'ready' after. */
  status(): 'idle' | 'loading' | 'ready';
  dispose(): void;
}

export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  onmessage: ((e: MessageEvent) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
}

export type WorkerFactory = () => WorkerLike;

const defaultFactory: WorkerFactory = () =>
  new Worker(new URL('./embedder.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;

export function createEmbedder(factory: WorkerFactory = defaultFactory): Embedder {
  let worker: WorkerLike | null = null;
  let state: 'idle' | 'loading' | 'ready' = 'idle';
  let nextId = 0;
  const pending = new Map<number, { resolve: (e: number[][]) => void; reject: (e: Error) => void }>();

  const failAll = (err: Error) => {
    for (const { reject } of pending.values()) reject(err);
    pending.clear();
  };

  const ensureWorker = (): WorkerLike => {
    if (worker) return worker;
    const w = factory();
    w.onmessage = (e: MessageEvent) => {
      const msg = e.data || {};
      if (msg.type === 'status') {
        state = msg.status === 'ready' ? 'ready' : 'loading';
        return;
      }
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      if (msg.type === 'result') entry.resolve(msg.embeddings);
      else entry.reject(new Error(msg.message || 'Embedding failed'));
    };
    w.onerror = (e: ErrorEvent) => {
      failAll(new Error(e.message || 'Embedding worker failed'));
      worker = null;
      state = 'idle';
    };
    worker = w;
    return w;
  };

  return {
    embed(texts: string[]): Promise<number[][]> {
      if (texts.length === 0) return Promise.resolve([]);
      const w = ensureWorker();
      const id = nextId++;
      return new Promise<number[][]>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        w.postMessage({ id, type: 'embed', texts });
      });
    },
    status: () => state,
    dispose() {
      failAll(new Error('Embedder disposed'));
      worker?.terminate();
      worker = null;
      state = 'idle';
    },
  };
}
