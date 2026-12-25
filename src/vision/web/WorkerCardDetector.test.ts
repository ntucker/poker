import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { WorkerCardDetector } from './WorkerCardDetector';

/** A worker that loads at once and can't take a frame. */
class FakeWorker {
  private readonly listeners: ((event: { data: unknown }) => void)[] = [];
  addEventListener(type: string, listener: (event: { data: unknown }) => void) {
    if (type === 'message') this.listeners.push(listener);
  }
  removeEventListener() {}
  terminate() {}
  postMessage(message: { type: string }) {
    if (message.type === 'load') {
      queueMicrotask(() =>
        this.listeners.forEach((listener) => listener({ data: { type: 'loaded' } })),
      );
      return;
    }
    throw new Error('DataCloneError');
  }
}

const real = { Worker: globalThis.Worker, window: (globalThis as { window?: unknown }).window };
afterEach(() => {
  Object.assign(globalThis, real);
});

describe('WorkerCardDetector', () => {
  it('closes a frame it could not send, and rejects with why', async () => {
    Object.assign(globalThis, {
      Worker: FakeWorker,
      window: { location: { href: 'http://localhost/' } },
    });
    const reader = await WorkerCardDetector.load();
    const frame = { close: jest.fn() } as unknown as ImageBitmap;
    await expect(reader.detect(frame)).rejects.toThrow('DataCloneError');
    expect(frame.close).toHaveBeenCalled();
  });
});
