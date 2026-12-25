import { useEffect, useState, type RefObject } from 'react';

import type { Card } from '../../hands/cards';
import { CARD_MODEL, LOOK_EVERY_MS } from '../model';
import type { CameraState } from '../ui/cameraState';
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
 * failure ends reading and turns the camera off; closing and opening it tries again.
 */
export function useCardCamera(
  video: RefObject<HTMLVideoElement | null>,
  see: (seen: readonly Card[]) => void,
): CameraState {
  const [state, setState] = useState<CameraState>({ kind: 'starting' });
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    const watch = async () => {
      // Refused before the permission prompt and the model download.
      if (!canReadFrames()) throw new UnsupportedBrowser();
      // The model loads while the camera starts.
      const loading = loadDetector();
      loading.catch(() => {});
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
      });
      if (stopped) return;
      const ended = feedEnded(stream);
      const view = video.current!;
      await play(view, stream);
      setState({ kind: 'loading' });
      const reader = await loading;
      setState({ kind: 'reading' });
      // Each look reads a frame the last one didn't, so a frozen feed can't vote a card in.
      let presented = 0;
      while (!stopped) {
        presented = await Promise.race([nextFrame(view, presented), ended]);
        if (stopped) return;
        const started = performance.now();
        const seen = await reader.detect(await modelSquare(view));
        if (stopped) return;
        see(seen);
        const took = performance.now() - started;
        setState({ kind: 'reading', secondsPerLook: took / 1000 });
        await wait(LOOK_EVERY_MS - took);
      }
    };
    const release = () => stream?.getTracks().forEach((track) => track.stop());
    watch()
      .catch((error: unknown) => {
        if (stopped) return;
        setState(
          error instanceof UnsupportedBrowser
            ? { kind: 'unsupported' }
            : error instanceof DOMException && error.name === 'NotAllowedError'
              ? { kind: 'blocked' }
              : { kind: 'failed', message: error instanceof Error ? error.message : String(error) },
        );
      })
      .finally(release);
    return () => {
      stopped = true;
      release();
    };
  }, [video, see]);
  return state;
}

class UnsupportedBrowser extends Error {}

/** Rejects when the camera's feed ends, such as when another app takes the camera. */
function feedEnded(stream: MediaStream): Promise<never> {
  const ended = new Promise<never>((_, reject) =>
    stream
      .getVideoTracks()[0]
      ?.addEventListener('ended', () => reject(new Error('The camera feed ended'))),
  );
  ended.catch(() => {});
  return ended;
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
