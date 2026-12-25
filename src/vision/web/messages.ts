import type { Card } from '../../hands/cards';

/**
 * What the page asks the detector worker: load the model, then read frames already cropped and
 * scaled to the model's square.
 */
export type ToWorker =
  | { readonly type: 'load' }
  | { readonly type: 'detect'; readonly id: number; readonly frame: ImageBitmap };

/** What the detector worker answers. */
export type FromWorker =
  | { readonly type: 'loaded' }
  | { readonly type: 'cards'; readonly id: number; readonly cards: readonly Card[] }
  | { readonly type: 'failed'; readonly id?: number; readonly message: string };
