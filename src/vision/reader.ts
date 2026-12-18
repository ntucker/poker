import type { Card } from '../hands/cards';

/**
 * The seams of camera card reading. Each part can be swapped on its own: the camera that
 * supplies frames, the detector (model and runtime) that finds cards in one frame, and the
 * stabilizer that turns many frames into reads.
 */

/** One card the detector found in one frame, with its score from 0 to 1. */
export interface CardSighting {
  readonly card: Card;
  readonly score: number;
}

/**
 * Finds the cards in one frame. `Frame` is whatever the platform's camera hands over (an
 * `ImageBitmap` on web). It runs off the UI thread; a call resolves once the frame is read.
 */
export interface CardDetector<Frame> {
  detect(frame: Frame): Promise<readonly CardSighting[]>;
  /** Frees the model and its thread. */
  close(): void;
}

/** A card read steadily enough to use, and how sure the read is, from 0 to 1. */
export interface CardRead {
  readonly card: Card;
  readonly confidence: number;
}
