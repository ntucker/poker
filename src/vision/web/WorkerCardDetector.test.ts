import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { WorkerCardDetector } from './WorkerCardDetector';

/** A worker that loads at once, then fails each frame as `onFrame` says. */
let onFrame: 'throw' | 'fail' = 'throw';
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
    if (onFrame === 'throw') throw new Error('DataCloneError');
    const { id } = message as unknown as { id: number };
    queueMicrotask(() =>
      this.listeners.forEach((listener) =>
        listener({ data: { type: 'failed', id, message: 'Session failed' } }),
      ),
    );
  }
}

const real = { Worker: globalThis.Worker, window: (globalThis as { window?: unknown }).window };
afterEach(() => {
  Object.assign(globalThis, real);
});

describe('WorkerCardDetector', () => {
  beforeEach(() => {
    Object.assign(globalThis, {
      Worker: FakeWorker,
      window: { location: { href: 'http://localhost/' } },
    });
  });

  it('retires the worker once the model fails on a frame', async () => {
    onFrame = 'fail';
    const reader = await WorkerCardDetector.load();
    await expect(reader.detect({ close: jest.fn() } as unknown as ImageBitmap)).rejects.toThrow(
      'Session failed',
    );
    expect(reader.alive).toBe(false);
  });

  it('closes a frame it could not send, and rejects with why', async () => {
    onFrame = 'throw';
    const reader = await WorkerCardDetector.load();
    const frame = { close: jest.fn() } as unknown as ImageBitmap;
    await expect(reader.detect(frame)).rejects.toThrow('DataCloneError');
    expect(frame.close).toHaveBeenCalled();
  });
});
