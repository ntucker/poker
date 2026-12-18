import { CARD_MODEL, type CardModel } from '../model';
import type { CardDetector, CardSighting } from '../reader';
import { ONNX_MODEL_URL, ORT_URL } from './files';
import type { FromWorker, ToWorker } from './messages';

/** The card model running in a Web Worker: frames go in, sightings come back. */
export class WorkerCardDetector implements CardDetector<ImageBitmap> {
  private next = 0;
  private readonly waiting = new Map<
    number,
    { resolve: (s: readonly CardSighting[]) => void; reject: (e: Error) => void }
  >();

  private constructor(private readonly worker: Worker) {
    worker.addEventListener('message', ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === 'loaded' || data.id === undefined) return;
      const waiter = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.type === 'sightings') waiter?.resolve(data.sightings);
      else waiter?.reject(new Error(data.message));
    });
  }

  /** Starts the worker and loads the model into it; resolves once it can read. */
  static async load(model: CardModel = CARD_MODEL): Promise<WorkerCardDetector> {
    const worker = new Worker(new URL('./detector.worker', window.location.href));
    const loaded = new Promise<void>((resolve, reject) => {
      const onMessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === 'sightings') return;
        worker.removeEventListener('message', onMessage);
        if (data.type === 'loaded') resolve();
        else reject(new Error(data.message));
      };
      worker.addEventListener('message', onMessage);
    });
    send(worker, {
      type: 'load',
      ortUrl: new URL(ORT_URL, window.location.href).href,
      modelUrl: new URL(ONNX_MODEL_URL, window.location.href).href,
      classes: model.classes,
      inputSize: model.inputSize,
      minScore: model.minScore,
    });
    try {
      await loaded;
    } catch (error) {
      worker.terminate();
      throw error;
    }
    return new WorkerCardDetector(worker);
  }

  detect(frame: ImageBitmap): Promise<readonly CardSighting[]> {
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      send(this.worker, { type: 'detect', id, frame }, [frame]);
    });
  }

  close() {
    this.worker.terminate();
    for (const waiter of this.waiting.values()) waiter.reject(new Error('The card reader closed'));
    this.waiting.clear();
  }
}

function send(worker: Worker, message: ToWorker, transfer: Transferable[] = []) {
  worker.postMessage(message, transfer);
}
