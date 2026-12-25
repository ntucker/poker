/** The part of a video element that tells when it shows a new frame. */
export type FrameSource = Pick<
  HTMLVideoElement,
  'requestVideoFrameCallback' | 'cancelVideoFrameCallback'
>;

/**
 * Resolves with the video's count of presented frames once it presents a frame after frame
 * `after` (from 0). A feed that stalls or freezes presents none, so it never resolves: the same
 * frame can't be read twice and count as two looks. Rejects, and stops waiting, once `signal`
 * aborts. Needs `requestVideoFrameCallback`: check `canReadFrames` first.
 */
export function nextFrame(view: FrameSource, after: number, signal: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    let request = 0;
    const stop = () => {
      view.cancelVideoFrameCallback(request);
      reject(signal.reason);
    };
    signal.addEventListener('abort', stop, { once: true });
    const wait = () => {
      request = view.requestVideoFrameCallback((_, { presentedFrames }) => {
        if (presentedFrames <= after) return wait();
        signal.removeEventListener('abort', stop);
        resolve(presentedFrames);
      });
    };
    wait();
  });
}

/**
 * Whether this browser can say when a video frame arrives, which reading cards needs. Browsers
 * without it (Firefox before 132) can't read cards: a playback-time check instead would count a
 * frozen live feed as moving.
 */
export function canReadFrames(): boolean {
  return (
    typeof HTMLVideoElement !== 'undefined' &&
    'requestVideoFrameCallback' in HTMLVideoElement.prototype
  );
}
