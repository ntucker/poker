import { useEffect, useState, type RefObject } from 'react';

import type { Card } from '../../hands/cards';
import { CARD_MODEL, LOOK_EVERY_MS } from '../model';
import { messageOf, type CameraState } from '../ui/cameraState';
import { centreSquare } from '../pixels';
import { canReadFrames, nextFrame } from './frames';
import { WorkerCardDetector } from './WorkerCardDetector';

/**
 * The model, loaded once and kept for the life of the page so the camera opens quickly the
 * second time. A load that failed, or a worker that crashed, is replaced on the next call.
 */
let detector:
  { readonly loading: Promise<WorkerCardDetector>; reader?: WorkerCardDetector } | undefined;

function loadDetector(): Promise<WorkerCardDetector> {
  // A load still in flight is kept too: it has no reader yet to have crashed.
  if (detector && (detector.reader?.alive ?? true)) return detector.loading;
  const next: NonNullable<typeof detector> = {
    loading: WorkerCardDetector.load().then(
      (reader) => {
        next.reader = reader;
        return reader;
      },
      (error: unknown) => {
        if (detector === next) detector = undefined;
        throw error;
      },
    ),
  };
  detector = next;
  return next.loading;
}

/**
 * Plays the back camera into `video` while mounted and hands each look's cards to `see`. Any
 * failure, or the camera's feed ending, ends the session at once: the camera turns off and a
 * look still on its way is dropped. Closing and opening the camera tries again.
 */
export function useCardCamera(
  video: RefObject<HTMLVideoElement | null>,
  see: (seen: readonly Card[]) => void,
): CameraState {
  // The camera mounts only after a tap, never in the pre-rendered first render, so this may read
  // the browser.
  const [state, setState] = useState<CameraState>(() =>
    canReadFrames() ? { kind: 'starting' } : { kind: 'unsupported' },
  );
  useEffect(() => {
    if (!canReadFrames()) return;
    const session = new AbortController();
    const { signal } = session;
    let stream: MediaStream | undefined;
    const release = () => stream?.getTracks().forEach((track) => track.stop());
    const end = (next: CameraState) => {
      if (signal.aborted) return;
      session.abort();
      release();
      setState(next);
    };
    const watch = async () => {
      // The model loads while the camera starts. A failed load, or a reader that stops at any time
      // after, ends the session at once, without waiting for the camera or a frame.
      const loading = loadDetector();
      loading.then(
        (reader) => {
          if (!signal.aborted) reader.whenStopped((reason) => end(stateOfError(reason)), signal);
        },
        (error: unknown) => end(stateOfError(error)),
      );
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
      });
      if (signal.aborted) {
        release();
        return;
      }
      stream
        .getVideoTracks()[0]
        ?.addEventListener(
          'ended',
          () => end({ kind: 'failed', message: 'The camera feed ended' }),
          { signal },
        );
      const view = video.current!;
      await play(view, stream);
      if (signal.aborted) return;
      setState({ kind: 'loading' });
      const reader = await loading;
      // Also ended by a reader that stopped while the camera started.
      if (signal.aborted) return;
      setState({ kind: 'reading' });
      // Each look reads a frame the last one didn't, so a frozen feed can't vote a card in.
      let presented = 0;
      for (;;) {
        presented = await nextFrame(view, presented, signal);
        const started = performance.now();
        const square = await modelSquare(view);
        if (signal.aborted) {
          square.close();
          return;
        }
        const seen = await reader.detect(square);
        if (signal.aborted) return;
        see(seen);
        const took = performance.now() - started;
        setState({ kind: 'reading', secondsPerLook: took / 1000 });
        await wait(LOOK_EVERY_MS - took);
      }
    };
    watch().catch((error: unknown) => end(stateOfError(error)));
    return () => {
      session.abort();
      release();
    };
  }, [video, see]);
  return state;
}

/** What a camera session that failed with `error` shows. */
function stateOfError(error: unknown): CameraState {
  if (error instanceof DOMException && error.name === 'NotAllowedError') return { kind: 'blocked' };
  return { kind: 'failed', message: messageOf(error) };
}

/** The video's centred square at the model's size: the only pixels the worker needs. */
function modelSquare(view: HTMLVideoElement): Promise<ImageBitmap> {
  const { x, y, side } = centreSquare(view.videoWidth, view.videoHeight);
  const size = CARD_MODEL.inputSize;
  return createImageBitmap(view, x, y, side, side, { resizeWidth: size, resizeHeight: size });
}

// Outside the hook: react-hooks/immutability rejects setting `srcObject` on the ref's element there.
async function play(view: HTMLVideoElement, stream: MediaStream) {
  view.srcObject = stream;
  await view.play();
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
