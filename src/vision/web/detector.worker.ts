/// <reference lib="webworker" />
/**
 * Runs the card model off the page's thread, so reading never stutters the screen. ONNX Runtime
 * is loaded as a plain script from the site rather than bundled, since it fetches its own
 * WebAssembly files.
 */
import type { InferenceSession } from 'onnxruntime-web';

import type { Card } from '../../hands/cards';
import { sightingsOfYolo } from '../yolo';
import type { FromWorker, ToWorker } from './messages';
import { centreSquare, planesOf } from './pixels';

declare const self: DedicatedWorkerGlobalScope & { ort: typeof import('onnxruntime-web') };

interface Loaded {
  readonly session: InferenceSession;
  readonly classes: readonly Card[];
  readonly canvas: OffscreenCanvasRenderingContext2D;
  readonly inputSize: number;
  readonly minScore: number;
}

let loaded: Loaded | undefined;

const answer = (message: FromWorker) => self.postMessage(message);

self.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  try {
    if (data.type === 'load') {
      loaded = await load(data);
      answer({ type: 'loaded' });
    } else {
      answer({ type: 'sightings', id: data.id, sightings: await detect(data.frame) });
    }
  } catch (error) {
    const id = data.type === 'detect' ? data.id : undefined;
    answer({ type: 'failed', id, message: String(error) });
  }
};

async function load(request: Extract<ToWorker, { type: 'load' }>): Promise<Loaded> {
  self.importScripts(`${request.ortUrl}ort.min.js`);
  const { ort } = self;
  ort.env.wasm.wasmPaths = request.ortUrl;
  // The GPU where the browser offers one to workers, else the CPU.
  const executionProviders = 'gpu' in self.navigator ? ['webgpu', 'wasm'] : ['wasm'];
  const session = await ort.InferenceSession.create(request.modelUrl, { executionProviders });
  const canvas = new OffscreenCanvas(request.inputSize, request.inputSize).getContext('2d', {
    willReadFrequently: true,
  });
  if (!canvas) throw new Error('This browser cannot draw off screen');
  return {
    session,
    classes: request.classes,
    canvas,
    inputSize: request.inputSize,
    minScore: request.minScore,
  };
}

async function detect(frame: ImageBitmap) {
  if (!loaded) {
    frame.close();
    throw new Error('The card model is not loaded yet');
  }
  const { session, classes, canvas, inputSize, minScore } = loaded;
  const { x, y, side } = centreSquare(frame.width, frame.height);
  canvas.drawImage(frame, x, y, side, side, 0, 0, inputSize, inputSize);
  frame.close();
  const pixels = canvas.getImageData(0, 0, inputSize, inputSize).data;
  const input = new self.ort.Tensor('float32', planesOf(pixels, inputSize * inputSize), [
    1,
    3,
    inputSize,
    inputSize,
  ]);
  const outputs = await session.run({ [session.inputNames[0]!]: input });
  const output = outputs[session.outputNames[0]!]!;
  return sightingsOfYolo(output.data as Float32Array, classes, minScore);
}
