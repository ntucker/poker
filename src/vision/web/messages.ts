import type { Card } from '../../hands/cards';
import type { CardSighting } from '../reader';

/** What the page asks the detector worker. */
export type ToWorker =
  | {
      readonly type: 'load';
      readonly ortUrl: string;
      readonly modelUrl: string;
      readonly classes: readonly Card[];
      readonly inputSize: number;
      readonly minScore: number;
    }
  | { readonly type: 'detect'; readonly id: number; readonly frame: ImageBitmap };

/** What the detector worker answers. */
export type FromWorker =
  | { readonly type: 'loaded' }
  | { readonly type: 'sightings'; readonly id: number; readonly sightings: readonly CardSighting[] }
  | { readonly type: 'failed'; readonly id?: number; readonly message: string };
