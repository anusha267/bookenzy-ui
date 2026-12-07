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

export interface EmbedderOptions {
  /**
   * Reject an embed call after this many ms and reset the worker, so a stuck first load
   * (a 23 MB download on a slow connection) never waits forever. Default 60000.
   */
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 60_000;

const defaultFactory: WorkerFactory = () =>
  new Worker(new URL('./embedder.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;

export function createEmbedder(factory: WorkerFactory = defaultFactory, { timeoutMs = DEFAULT_TIMEOUT_MS }: EmbedderOptions = {}): Embedder {
  let worker: WorkerLike | null = null;
  let state: 'idle' | 'loading' | 'ready' = 'idle';
  let nextId = 0;
  const pending = new Map<number, { resolve: (e: number[][]) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();

  const clearEntry = (id: number) => {
    const entry = pending.get(id);
    if (entry) clearTimeout(entry.timer);
    pending.delete(id);
  };

  const resetWorker = () => {
    worker?.terminate();
    worker = null;
    state = 'idle';
  };

  const failAll = (err: Error) => {
    for (const [id, { reject }] of pending) {
      clearTimeout(pending.get(id)!.timer);
      reject(err);
    }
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
      clearEntry(msg.id);
      if (msg.type === 'result') entry.resolve(msg.embeddings);
      else entry.reject(new Error(msg.message || 'Embedding failed'));
    };
    w.onerror = (e: ErrorEvent) => {
      failAll(new Error(e.message || 'Embedding worker failed'));
      resetWorker();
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
        const timer = setTimeout(() => {
          // A timed-out load leaves the worker in an unknown state: reset it so the next
          // call starts fresh instead of queueing behind a stuck one.
          resetWorker();
          reject(new Error(`Embedding timed out after ${Math.round(timeoutMs / 1000)}s`));
        }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        w.postMessage({ id, type: 'embed', texts });
      });
    },
    status: () => state,
    dispose() {
      failAll(new Error('Embedder disposed'));
      resetWorker();
    },
  };
}
