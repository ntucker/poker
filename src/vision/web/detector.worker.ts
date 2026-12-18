/// <reference lib="webworker" />
/**
 * Runs the card model off the page's thread, so reading never stutters the screen. ONNX Runtime
 * is loaded as a plain script from the site rather than bundled, since it fetches its own
 * WebAssembly files.
 */
import type { InferenceSession, Tensor } from 'onnxruntime-web';

import { CARD_MODEL } from '../model';
import { cardsOfYolo } from '../yolo';
import type { FromWorker, ToWorker } from './messages';
import { writePlanes } from '../pixels';

declare const self: DedicatedWorkerGlobalScope & { ort: typeof import('onnxruntime-web') };

const { classes, inputSize, minScore } = CARD_MODEL;
const BASE = process.env.EXPO_BASE_URL ?? '';
/** Where the site serves ONNX Runtime's script and WebAssembly files. */
const ORT_URL = new URL(`${BASE}/ort/`, self.location.href).href;
/** The web's copy of the card model. */
const MODEL_URL = new URL(`${BASE}/models/cards.onnx`, self.location.href).href;

/** The model and the buffers each look reuses. */
interface Loaded {
  readonly session: InferenceSession;
  readonly canvas: OffscreenCanvasRenderingContext2D;
  readonly planes: Float32Array;
  readonly input: Tensor;
}

let loaded: Loaded | undefined;

const answer = (message: FromWorker) => self.postMessage(message);

self.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  try {
    if (data.type === 'load') {
      loaded = await load();
      answer({ type: 'loaded' });
    } else {
      answer({ type: 'cards', id: data.id, cards: await detect(data.frame) });
    }
  } catch (error) {
    const id = data.type === 'detect' ? data.id : undefined;
    answer({ type: 'failed', id, message: String(error) });
  }
};

async function load(): Promise<Loaded> {
  self.importScripts(`${ORT_URL}ort.min.js`);
  const { ort } = self;
  ort.env.wasm.wasmPaths = ORT_URL;
  // The GPU where the browser offers one to workers, else the CPU.
  const executionProviders = 'gpu' in self.navigator ? ['webgpu', 'wasm'] : ['wasm'];
  const session = await ort.InferenceSession.create(MODEL_URL, { executionProviders });
  const canvas = new OffscreenCanvas(inputSize, inputSize).getContext('2d', {
    willReadFrequently: true,
  });
  if (!canvas) throw new Error('This browser cannot draw off screen');
  const planes = new Float32Array(3 * inputSize * inputSize);
  const input = new ort.Tensor('float32', planes, [1, 3, inputSize, inputSize]);
  return { session, canvas, planes, input };
}

async function detect(frame: ImageBitmap) {
  try {
    if (!loaded) throw new Error('The card model is not loaded yet');
    const { session, canvas, planes, input } = loaded;
    canvas.drawImage(frame, 0, 0);
    writePlanes(canvas.getImageData(0, 0, inputSize, inputSize).data, planes);
    const outputs = await session.run({ [session.inputNames[0]!]: input });
    return cardsOfYolo(outputs[session.outputNames[0]!]!.data as Float32Array, classes, minScore);
  } finally {
    frame.close();
  }
}
