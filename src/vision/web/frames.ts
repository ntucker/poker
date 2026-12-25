/** The parts of a video element that tell when it shows a new frame. */
export type FrameSource = Pick<HTMLVideoElement, 'currentTime'> &
  Partial<Pick<HTMLVideoElement, 'requestVideoFrameCallback'>>;

/** How often to check the video's time where the browser can't say when a frame arrives. */
const POLL_MS = 30;

/**
 * Resolves with the next frame's count once the video presents a frame after frame `after`
 * (from 0). A feed that stalls or freezes presents none, so it never resolves: the same frame
 * can't be read twice and count as two looks.
 */
export function nextFrame(view: FrameSource, after: number): Promise<number> {
  return new Promise((resolve) => {
    if (view.requestVideoFrameCallback) {
      const wait = () =>
        view.requestVideoFrameCallback!((_, { presentedFrames }) =>
          presentedFrames > after ? resolve(presentedFrames) : wait(),
        );
      wait();
      return;
    }
    // Without frame callbacks, a frame counts as new once the playback time moves.
    const start = view.currentTime;
    const timer = setInterval(() => {
      if (view.currentTime === start) return;
      clearInterval(timer);
      resolve(after + 1);
    }, POLL_MS);
  });
}
