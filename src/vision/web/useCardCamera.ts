import { useEffect, useState, type RefObject } from 'react';

import type { Card } from '../../hands/cards';
import { CARD_MODEL, LOOK_EVERY_MS } from '../model';
import type { CameraState } from '../ui/cameraState';
import { centreSquare } from './pixels';
import { WorkerCardDetector } from './WorkerCardDetector';

/**
 * The model, loaded once and kept for the life of the page so the camera opens quickly the
 * second time; replaced if its worker crashed.
 */
let detector: Promise<WorkerCardDetector> | undefined;

async function loadDetector(): Promise<WorkerCardDetector> {
  const kept = await detector?.catch(() => undefined);
  if (kept?.alive) return kept;
  detector = WorkerCardDetector.load();
  return detector;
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
      // The model loads while the camera starts.
      const loading = loadDetector();
      loading.catch(() => {});
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
      });
      if (stopped) return;
      const view = video.current!;
      await play(view, stream);
      setState({ kind: 'loading' });
      const reader = await loading;
      setState({ kind: 'reading' });
      while (!stopped) {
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
          error instanceof DOMException && error.name === 'NotAllowedError'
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

/** The video's centred square at the model's size: the only pixels the worker needs. */
function modelSquare(view: HTMLVideoElement): Promise<ImageBitmap> {
  const { x, y, side } = centreSquare(view.videoWidth, view.videoHeight);
  const size = CARD_MODEL.inputSize;
  return createImageBitmap(view, x, y, side, side, { resizeWidth: size, resizeHeight: size });
}

// Outside the hook: the compiler's lint forbids changing a hook argument's element.
async function play(view: HTMLVideoElement, stream: MediaStream) {
  view.srcObject = stream;
  await view.play();
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
