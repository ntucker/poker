import { useEffect, useState, type RefObject } from 'react';

import type { CardSighting } from '../reader';
import { LOOK_EVERY_MS, type CameraState } from '../ui/cameraState';
import { WorkerCardDetector } from './WorkerCardDetector';

/**
 * The model, loaded once and kept for the life of the page so the camera opens quickly the
 * second time. A failed read drops it, so the next open starts a fresh worker.
 */
let detector: Promise<WorkerCardDetector> | undefined;

function loadDetector(): Promise<WorkerCardDetector> {
  detector ??= WorkerCardDetector.load().catch((error: unknown) => {
    detector = undefined;
    throw error;
  });
  return detector;
}

function dropDetector() {
  void detector?.then((reader) => reader.close()).catch(() => {});
  detector = undefined;
}

/**
 * Plays the back camera into `video` while mounted and hands each look's sightings to `see`.
 */
export function useCardCamera(
  video: RefObject<HTMLVideoElement | null>,
  see: (sightings: readonly CardSighting[]) => void,
): CameraState {
  const [state, setState] = useState<CameraState>({ kind: 'starting' });
  useEffect(() => {
    const stop = new AbortController();
    const { signal } = stop;
    let stream: MediaStream | undefined;
    const watch = async () => {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
      });
      if (signal.aborted) return;
      const view = video.current!;
      await play(view, stream);
      setState({ kind: 'loading' });
      const reader = await loadDetector();
      setState({ kind: 'reading' });
      while (!signal.aborted) {
        const started = performance.now();
        const sightings = await reader.detect(await createImageBitmap(view));
        if (signal.aborted) return;
        see(sightings);
        const took = performance.now() - started;
        setState({ kind: 'reading', secondsPerLook: took / 1000 });
        await wait(LOOK_EVERY_MS - took);
      }
    };
    const release = () => stream?.getTracks().forEach((track) => track.stop());
    // Any failure ends reading and turns the camera off; closing and opening it tries again.
    watch()
      .catch((error: unknown) => {
        if (signal.aborted) return;
        if (!(error instanceof DOMException)) dropDetector();
        setState(
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? { kind: 'blocked' }
            : { kind: 'failed', message: error instanceof Error ? error.message : String(error) },
        );
      })
      .finally(release);
    return () => {
      stop.abort();
      release();
    };
  }, [video, see]);
  return state;
}

async function play(view: HTMLVideoElement, stream: MediaStream) {
  view.srcObject = stream;
  await view.play();
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
