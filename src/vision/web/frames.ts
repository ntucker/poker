/** The part of a video element that tells when it shows a new frame. */
export type FrameSource = Pick<HTMLVideoElement, 'requestVideoFrameCallback'>;

/**
 * Resolves with the video's count of presented frames once it presents a frame after frame
 * `after` (from 0). A feed that stalls or freezes presents none, so it never resolves: the same
 * frame can't be read twice and count as two looks. Browsers without `requestVideoFrameCallback`
 * (Firefox before 132) are refused before the camera starts (`canReadFrames`): a playback-time
 * check would count a frozen live feed as moving.
 */
export function nextFrame(view: FrameSource, after: number): Promise<number> {
  return new Promise((resolve) => {
    const wait = () =>
      view.requestVideoFrameCallback((_, { presentedFrames }) =>
        presentedFrames > after ? resolve(presentedFrames) : wait(),
      );
    wait();
  });
}

/** Whether this browser can say when a video frame arrives, which reading cards needs. */
export function canReadFrames(): boolean {
  return (
    typeof HTMLVideoElement !== 'undefined' &&
    'requestVideoFrameCallback' in HTMLVideoElement.prototype
  );
}
