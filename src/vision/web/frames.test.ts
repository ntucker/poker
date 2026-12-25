import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { canReadFrames, nextFrame, type FrameSource } from './frames';

/** A video whose frames the test presents by hand. */
function video() {
  let waiting: VideoFrameRequestCallback | undefined;
  const view: FrameSource = {
    requestVideoFrameCallback: (callback) => {
      waiting = callback;
      return 1;
    },
    cancelVideoFrameCallback: () => {
      waiting = undefined;
    },
  };
  const present = (presentedFrames: number) => {
    const callback = waiting;
    waiting = undefined;
    callback?.(0, { presentedFrames } as VideoFrameCallbackMetadata);
  };
  return { view, present, isWaiting: () => waiting !== undefined };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('nextFrame', () => {
  it('waits for a frame after the one last read', async () => {
    const { view, present } = video();
    const next = jest.fn();
    void nextFrame(view, 4, new AbortController().signal).then(next);
    present(4);
    await flush();
    expect(next).not.toHaveBeenCalled();
    present(5);
    await flush();
    expect(next).toHaveBeenCalledWith(5);
  });

  it('never resolves while the feed is frozen', async () => {
    const { view } = video();
    const next = jest.fn();
    void nextFrame(view, 4, new AbortController().signal).then(next);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(next).not.toHaveBeenCalled();
  });

  it('stops waiting when the session ends', async () => {
    const { view, isWaiting } = video();
    const session = new AbortController();
    const next = nextFrame(view, 4, session.signal);
    session.abort();
    await expect(next).rejects.toBeDefined();
    expect(isWaiting()).toBe(false);
  });
});

describe('nextFrame when the session already ended', () => {
  it('rejects without asking for a frame', async () => {
    const view = {
      requestVideoFrameCallback: jest.fn(() => 1),
      cancelVideoFrameCallback: jest.fn(),
    };
    const session = new AbortController();
    session.abort();
    await expect(nextFrame(view, 4, session.signal)).rejects.toBeDefined();
    expect(view.requestVideoFrameCallback).not.toHaveBeenCalled();
    expect(view.cancelVideoFrameCallback).not.toHaveBeenCalled();
  });
});

describe('canReadFrames', () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'HTMLVideoElement');
  const stub = (video: unknown) =>
    Object.defineProperty(globalThis, 'HTMLVideoElement', { value: video, configurable: true });
  afterEach(() => {
    if (real) Object.defineProperty(globalThis, 'HTMLVideoElement', real);
    else delete (globalThis as { HTMLVideoElement?: unknown }).HTMLVideoElement;
  });

  it('needs videos that report each new frame', () => {
    stub(class {});
    expect(canReadFrames()).toBe(false);
    stub(
      class {
        requestVideoFrameCallback() {}
      },
    );
    expect(canReadFrames()).toBe(true);
  });
});
