import type { Card } from '../../hands/cards';
import type { FromWorker, ToWorker } from './messages';

interface Waiter {
  readonly resolve: (cards: readonly Card[]) => void;
  readonly reject: (error: Error) => void;
}

/** The card model running in a Web Worker: frames go in, cards come back. */
export class WorkerCardDetector {
  private next = 0;
  private readonly waiting = new Map<number, Waiter>();
  /** Why the worker stopped, once it has: every read after that fails at once. */
  private stopped: Error | undefined;
  private readonly onStop = new Set<(reason: Error) => void>();

  private constructor(private readonly worker: Worker) {
    worker.addEventListener('message', ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === 'loaded' || data.id === undefined) return;
      if (data.type === 'failed') {
        // A model that fails on a frame may keep failing: the worker is retired, so the camera
        // opened again loads a fresh one.
        this.stop(new Error(data.message));
        return;
      }
      const waiter = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      waiter?.resolve(data.cards);
    });
    worker.addEventListener('error', (event) =>
      this.stop(new Error(event.message || 'The card reader crashed')),
    );
  }

  /** Starts the worker and loads the model into it; resolves once it can read. */
  static async load(): Promise<WorkerCardDetector> {
    const worker = new Worker(new URL('./detector.worker', window.location.href));
    const loaded = new Promise<void>((resolve, reject) => {
      const onMessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === 'cards') return;
        worker.removeEventListener('message', onMessage);
        if (data.type === 'loaded') resolve();
        else reject(new Error(data.message));
      };
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', (event) => reject(new Error(event.message)));
    });
    worker.postMessage({ type: 'load' } satisfies ToWorker);
    try {
      await loaded;
    } catch (error) {
      worker.terminate();
      throw error;
    }
    return new WorkerCardDetector(worker);
  }

  /** Whether the worker still runs; a crashed one is replaced on the next load. */
  get alive(): boolean {
    return !this.stopped;
  }

  /** Calls `listener` once the worker stops, at once if it has, until `signal` aborts. */
  whenStopped(listener: (reason: Error) => void, signal: AbortSignal): void {
    if (this.stopped) return listener(this.stopped);
    this.onStop.add(listener);
    signal.addEventListener('abort', () => this.onStop.delete(listener), { once: true });
  }

  /**
   * Reads one frame, already cropped and scaled to the model's square. The frame moves to the
   * worker; resolves with the cards it found.
   */
  detect(frame: ImageBitmap): Promise<readonly Card[]> {
    if (this.stopped) {
      frame.close();
      return Promise.reject(this.stopped);
    }
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      try {
        this.worker.postMessage({ type: 'detect', id, frame } satisfies ToWorker, [frame]);
      } catch (error) {
        // The frame never moved, so it is still this side's to close.
        this.waiting.delete(id);
        frame.close();
        reject(error);
      }
    });
  }

  private stop(reason: Error) {
    this.worker.terminate();
    this.stopped ??= reason;
    for (const waiter of this.waiting.values()) waiter.reject(this.stopped);
    this.waiting.clear();
    for (const listener of this.onStop) listener(this.stopped);
    this.onStop.clear();
  }
}
