import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { canReadFrames, nextFrame, type FrameSource } from './frames';

/** A video whose frames the test presents by hand. */
function video() {
  const waiting: VideoFrameRequestCallback[] = [];
  const view: FrameSource = {
    requestVideoFrameCallback: (callback) => waiting.push(callback),
  };
  const present = (presentedFrames: number) => {
    const callbacks = waiting.splice(0);
    callbacks.forEach((callback) => callback(0, { presentedFrames } as VideoFrameCallbackMetadata));
  };
  return { view, present };
}

describe('nextFrame', () => {
  it('waits for a frame after the one last read', async () => {
    const { view, present } = video();
    const next = jest.fn();
    void nextFrame(view, 4).then(next);
    present(4);
    await Promise.resolve();
    expect(next).not.toHaveBeenCalled();
    present(5);
    await Promise.resolve();
    expect(next).toHaveBeenCalledWith(5);
  });

  it('never resolves while the feed is frozen', async () => {
    const { view } = video();
    const next = jest.fn();
    void nextFrame(view, 4).then(next);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(next).not.toHaveBeenCalled();
  });
});

describe('canReadFrames', () => {
  const real = (globalThis as { HTMLVideoElement?: unknown }).HTMLVideoElement;
  afterEach(() => {
    (globalThis as { HTMLVideoElement?: unknown }).HTMLVideoElement = real;
  });

  it('needs videos that report each new frame', () => {
    class OldVideo {}
    class Video {
      requestVideoFrameCallback() {}
    }
    (globalThis as { HTMLVideoElement?: unknown }).HTMLVideoElement = OldVideo;
    expect(canReadFrames()).toBe(false);
    (globalThis as { HTMLVideoElement?: unknown }).HTMLVideoElement = Video;
    expect(canReadFrames()).toBe(true);
  });
});
