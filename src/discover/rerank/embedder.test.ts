import { createEmbedder, type WorkerLike } from './embedder';

/** A fake worker that records messages and answers on demand. */
function fakeWorker(autoAnswer = true) {
  const messages: any[] = [];
  const worker: WorkerLike & { answer: (id: number, msg: object) => void } = {
    onmessage: null,
    onerror: null,
    postMessage(m: any) {
      messages.push(m);
      if (autoAnswer && m.type === 'embed') {
        queueMicrotask(() => worker.onmessage?.({ data: { id: m.id, type: 'result', embeddings: [[1, 0]] } } as MessageEvent));
      }
    },
    terminate: vi.fn(),
    answer(id, msg) {
      worker.onmessage?.({ data: { id, ...msg } } as MessageEvent);
    },
  };
  return { worker, messages };
}

describe('createEmbedder', () => {
  test('creates no worker until the first embed', async () => {
    const { worker, messages } = fakeWorker();
    const factory = vi.fn(() => worker);
    const e = createEmbedder(factory);
    expect(factory).not.toHaveBeenCalled();
    expect(e.status()).toBe('idle');
    await e.embed(['hello']);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(messages).toEqual([{ id: 0, type: 'embed', texts: ['hello'] }]);
  });

  test('embeds an empty list without a worker', async () => {
    const factory = vi.fn(() => fakeWorker().worker);
    const e = createEmbedder(factory);
    expect(await e.embed([])).toEqual([]);
    expect(factory).not.toHaveBeenCalled();
  });

  test('resolves concurrent calls independently by id', async () => {
    const { worker } = fakeWorker(false);
    const e = createEmbedder(() => worker);
    const p0 = e.embed(['a']);
    const p1 = e.embed(['b']);
    worker.answer(1, { type: 'result', embeddings: [[0, 1]] });
    worker.answer(0, { type: 'result', embeddings: [[1, 0]] });
    expect(await p0).toEqual([[1, 0]]);
    expect(await p1).toEqual([[0, 1]]);
  });

  test('tracks loading and ready status from the worker', async () => {
    const { worker } = fakeWorker(false);
    const e = createEmbedder(() => worker);
    const p = e.embed(['a']);
    worker.onmessage?.({ data: { type: 'status', status: 'loading' } } as MessageEvent);
    expect(e.status()).toBe('loading');
    worker.onmessage?.({ data: { type: 'status', status: 'ready' } } as MessageEvent);
    expect(e.status()).toBe('ready');
    worker.answer(0, { type: 'result', embeddings: [] });
    await p;
  });

  test('rejects only the failed request on an error message', async () => {
    const { worker } = fakeWorker(false);
    const e = createEmbedder(() => worker);
    const p0 = e.embed(['a']);
    const p1 = e.embed(['b']);
    worker.answer(0, { type: 'error', message: 'model exploded' });
    await expect(p0).rejects.toThrow('model exploded');
    worker.answer(1, { type: 'result', embeddings: [[1]] });
    expect(await p1).toEqual([[1]]);
  });

  test('a worker error rejects every pending request and resets to idle', async () => {
    const { worker } = fakeWorker(false);
    const e = createEmbedder(() => worker);
    const p = e.embed(['a']);
    worker.onerror?.({ message: 'crashed' } as ErrorEvent);
    await expect(p).rejects.toThrow('crashed');
    expect(e.status()).toBe('idle');
  });

  test('dispose terminates the worker and rejects pending requests', async () => {
    const { worker } = fakeWorker(false);
    const e = createEmbedder(() => worker);
    const p = e.embed(['a']);
    e.dispose();
    await expect(p).rejects.toThrow('disposed');
    expect(worker.terminate).toHaveBeenCalled();
    expect(e.status()).toBe('idle');
  });

  test('a stuck load times out, resets the worker and the next call starts fresh', async () => {
    vi.useFakeTimers();
    try {
      const stuck = fakeWorker(false);
      const fresh = fakeWorker(true);
      const factory = vi.fn().mockImplementationOnce(() => stuck.worker).mockImplementation(() => fresh.worker);
      const e = createEmbedder(factory, { timeoutMs: 1000 });
      const p = e.embed(['a']);
      const assertion = expect(p).rejects.toThrow('timed out after 1s');
      await vi.advanceTimersByTimeAsync(1001);
      await assertion;
      expect(stuck.worker.terminate).toHaveBeenCalled();
      expect(e.status()).toBe('idle');
      // Next embed uses a new worker, not the stuck one.
      expect(await e.embed(['b'])).toEqual([[1, 0]]);
      expect(factory).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
