import { CARD_MODEL } from '../model';
import type { CardSighting } from '../reader';
import { ONNX_MODEL_URL, ORT_URL } from './files';
import type { FromWorker, ToWorker } from './messages';

interface Waiter {
  readonly resolve: (sightings: readonly CardSighting[]) => void;
  readonly reject: (error: Error) => void;
}

/** The card model running in a Web Worker: frames go in, sightings come back. */
export class WorkerCardDetector {
  private next = 0;
  private readonly waiting = new Map<number, Waiter>();
  /** Set once the worker has crashed: every read after it fails at once. */
  private crashed: Error | undefined;

  private constructor(private readonly worker: Worker) {
    worker.addEventListener('message', ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === 'loaded' || data.id === undefined) return;
      const waiter = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.type === 'sightings') waiter?.resolve(data.sightings);
      else waiter?.reject(new Error(data.message));
    });
    worker.addEventListener('error', (event) => {
      this.crashed = new Error(event.message || 'The card reader crashed');
      for (const waiter of this.waiting.values()) waiter.reject(this.crashed);
      this.waiting.clear();
    });
  }

  /** Starts the worker and loads the model into it; resolves once it can read. */
  static async load(): Promise<WorkerCardDetector> {
    const worker = new Worker(new URL('./detector.worker', window.location.href));
    const loaded = new Promise<void>((resolve, reject) => {
      const onMessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === 'sightings') return;
        worker.removeEventListener('message', onMessage);
        if (data.type === 'loaded') resolve();
        else reject(new Error(data.message));
      };
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', (event) => reject(new Error(event.message)));
    });
    send(worker, {
      type: 'load',
      ortUrl: new URL(ORT_URL, window.location.href).href,
      modelUrl: new URL(ONNX_MODEL_URL, window.location.href).href,
      classes: CARD_MODEL.classes,
      inputSize: CARD_MODEL.inputSize,
      minScore: CARD_MODEL.minScore,
    });
    try {
      await loaded;
    } catch (error) {
      worker.terminate();
      throw error;
    }
    return new WorkerCardDetector(worker);
  }

  /** Reads one frame, which moves to the worker; resolves with the cards it found. */
  detect(frame: ImageBitmap): Promise<readonly CardSighting[]> {
    if (this.crashed) {
      frame.close();
      return Promise.reject(this.crashed);
    }
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      send(this.worker, { type: 'detect', id, frame }, [frame]);
    });
  }

  /** Stops the worker; reads still waiting fail. */
  close() {
    this.worker.terminate();
    this.crashed ??= new Error('The card reader closed');
    for (const waiter of this.waiting.values()) waiter.reject(this.crashed);
    this.waiting.clear();
  }
}

function send(worker: Worker, message: ToWorker, transfer: Transferable[] = []) {
  worker.postMessage(message, transfer);
}
