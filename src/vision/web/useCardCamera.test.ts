import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { Card } from '../../hands/cards';
import { useCardCamera } from './useCardCamera';

const NINE: Card = { rank: '9', suit: 'h' };

/** Reads the test answers by hand, one at a time. */
const mockReads: ((cards: readonly Card[]) => void)[] = [];
jest.mock('./WorkerCardDetector', () => ({
  WorkerCardDetector: {
    load: () =>
      Promise.resolve({
        alive: true,
        detect: () => new Promise((resolve) => mockReads.push(resolve)),
      }),
  },
}));

/** A browser with a camera whose feed the test can end, and a video whose frames it presents. */
function browser({ frames = true } = {}) {
  const ended: (() => void)[] = [];
  const track = {
    stop: jest.fn(),
    addEventListener: (_: string, listener: () => void) => ended.push(listener),
  };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const getUserMedia = jest.fn(() => Promise.resolve(stream));
  let frame: VideoFrameRequestCallback | undefined;
  let presented = 0;
  const view = {
    videoWidth: 640,
    videoHeight: 480,
    srcObject: null,
    play: () => Promise.resolve(),
    requestVideoFrameCallback: (callback: VideoFrameRequestCallback) => {
      frame = callback;
      return 1;
    },
    cancelVideoFrameCallback: () => {
      frame = undefined;
    },
  };
  const define = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { value, configurable: true });
  define(
    'HTMLVideoElement',
    frames
      ? class {
          requestVideoFrameCallback() {}
        }
      : class {},
  );
  define('navigator', { mediaDevices: { getUserMedia } });
  define('createImageBitmap', () => Promise.resolve({ close: jest.fn() }));
  return {
    video: { current: view as unknown as HTMLVideoElement },
    getUserMedia,
    track,
    present: async () => {
      const callback = frame;
      frame = undefined;
      await act(async () => callback?.(0, { presentedFrames: ++presented } as never));
    },
    endFeed: () => act(() => ended.forEach((listener) => listener())),
  };
}

const saved = ['HTMLVideoElement', 'navigator', 'createImageBitmap'].map(
  (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
);
beforeEach(() => {
  mockReads.length = 0;
});
afterEach(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete (globalThis as Record<string, unknown>)[name];
  }
});

describe('useCardCamera', () => {
  it('refuses a browser that cannot report frames before asking for the camera', async () => {
    const { video, getUserMedia } = browser({ frames: false });
    const { result } = await renderHook(() => useCardCamera(video, jest.fn()));
    expect(result.current).toEqual({ kind: 'unsupported' });
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('ends at once when the feed ends, dropping the look still being read', async () => {
    const { video, present, endFeed, track } = browser();
    const see = jest.fn();
    const { result } = await renderHook(() => useCardCamera(video, see));
    await waitFor(() => expect(result.current.kind).toBe('reading'));
    await present();
    await waitFor(() => expect(mockReads).toHaveLength(1));
    await endFeed();
    expect(result.current).toEqual({ kind: 'failed', message: 'The camera feed ended' });
    expect(track.stop).toHaveBeenCalled();
    await act(async () => mockReads[0]!([NINE]));
    expect(see).not.toHaveBeenCalled();
  });
});
