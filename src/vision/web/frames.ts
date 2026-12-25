/** The part of a video element that tells when it shows a new frame. */
export type FrameSource = Pick<HTMLVideoElement, 'requestVideoFrameCallback'>;

/**
 * Resolves with the video's count of presented frames once it presents a frame after frame
 * `after` (from 0). A feed that stalls or freezes presents none, so it never resolves: the same
 * frame can't be read twice and count as two looks. Browsers without `requestVideoFrameCallback`
 * (Firefox before 132) are refused: a playback-time check would count a frozen live feed as
 * moving.
 */
export function nextFrame(view: FrameSource, after: number): Promise<number> {
  if (typeof view.requestVideoFrameCallback !== 'function') {
    return Promise.reject(new Error('this browser is too old to read cards: update it'));
  }
  return new Promise((resolve) => {
    const wait = () =>
      view.requestVideoFrameCallback((_, { presentedFrames }) =>
        presentedFrames > after ? resolve(presentedFrames) : wait(),
      );
    wait();
  });
}
