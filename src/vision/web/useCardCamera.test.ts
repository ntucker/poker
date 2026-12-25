import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { Card } from '../../hands/cards';
import { useCardCamera } from './useCardCamera';

const NINE: Card = { rank: '9', suit: 'h' };

/** Reads the test answers by hand, one at a time. */
const mockReads: ((cards: readonly Card[]) => void)[] = [];
/** Every reader loaded: each test marks them dead, so the page's kept model loads again. */
interface MockReader {
  alive: boolean;
  /** Set for a reader that stops before the session listens. */
  stoppedWith?: Error;
  crash?: (reason: Error) => void;
  detect: () => Promise<unknown>;
  whenStopped: (listener: (reason: Error) => void) => void;
}
const mockReaders: MockReader[] = [];
/** When set, the next reader loaded has already stopped with it. */
let mockStoppedWith: Error | undefined;
const mockLoad = jest.fn(() => {
  const reader: MockReader = {
    alive: !mockStoppedWith,
    stoppedWith: mockStoppedWith,
    detect: () => new Promise((resolve) => mockReads.push(resolve)),
    whenStopped: (listener: (reason: Error) => void) => {
      if (reader.stoppedWith) listener(reader.stoppedWith);
      else reader.crash = listener;
    },
  };
  mockReaders.push(reader);
  return Promise.resolve(reader);
});
jest.mock('./WorkerCardDetector', () => ({ WorkerCardDetector: { load: () => mockLoad() } }));

/** A browser with a camera whose feed the test can end, and a video whose frames it presents. */
function browser({ frames = true, play = () => Promise.resolve() } = {}) {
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
    play,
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
  mockStoppedWith = undefined;
  mockLoad.mockClear();
  for (const reader of mockReaders) reader.alive = false;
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

  it('ends at once when the model fails to load, while the video still starts', async () => {
    mockLoad.mockImplementationOnce(() => Promise.reject(new Error('No model')));
    const { video, track } = browser({ play: () => new Promise(() => {}) });
    const see = jest.fn();
    const { result } = await renderHook(() => useCardCamera(video, see));
    await waitFor(() => expect(result.current).toEqual({ kind: 'failed', message: 'No model' }));
    expect(track.stop).toHaveBeenCalled();
  });

  it('ends at once when the card reader crashes between looks', async () => {
    const { video, track } = browser();
    const see = jest.fn();
    const { result } = await renderHook(() => useCardCamera(video, see));
    await waitFor(() => expect(result.current.kind).toBe('reading'));
    // No frame comes after the crash.
    await act(async () => mockReaders.at(-1)!.crash!(new Error('The card reader crashed')));
    expect(result.current).toEqual({ kind: 'failed', message: 'The card reader crashed' });
    expect(track.stop).toHaveBeenCalled();
  });

  it('ends when the card reader stopped before the camera started', async () => {
    mockStoppedWith = new Error('The card reader crashed');
    const { video, track } = browser();
    const see = jest.fn();
    const { result } = await renderHook(() => useCardCamera(video, see));
    await waitFor(() =>
      expect(result.current).toEqual({ kind: 'failed', message: 'The card reader crashed' }),
    );
    expect(track.stop).toHaveBeenCalled();
  });

  it('ends at once when the card reader crashes while the video still starts', async () => {
    let started = () => {};
    const { video, track, present } = browser({
      play: () => new Promise<void>((resolve) => (started = resolve)),
    });
    const see = jest.fn();
    const { result } = await renderHook(() => useCardCamera(video, see));
    await waitFor(() => expect(mockReaders.at(-1)?.crash).toBeDefined());
    await act(async () => mockReaders.at(-1)!.crash!(new Error('The card reader crashed')));
    expect(result.current).toEqual({ kind: 'failed', message: 'The card reader crashed' });
    expect(track.stop).toHaveBeenCalled();
    // The video starting late doesn't start reading.
    await act(async () => started());
    await present();
    expect(result.current.kind).toBe('failed');
    expect(mockReads).toHaveLength(0);
  });

  it('loads the card reader again on the next open once it stopped, and reuses a live one', async () => {
    const { video } = browser();
    const see = jest.fn();
    const first = await renderHook(() => useCardCamera(video, see));
    await waitFor(() => expect(first.result.current.kind).toBe('reading'));
    await first.unmount();
    const second = await renderHook(() => useCardCamera(video, see));
    await waitFor(() => expect(second.result.current.kind).toBe('reading'));
    expect(mockLoad).toHaveBeenCalledTimes(1);
    await second.unmount();
    mockReaders.at(-1)!.alive = false;
    const third = await renderHook(() => useCardCamera(video, see));
    await waitFor(() => expect(third.result.current.kind).toBe('reading'));
    expect(mockLoad).toHaveBeenCalledTimes(2);
  });
});
