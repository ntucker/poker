import type { Card } from '../hands/cards';
import info from '../../assets/models/cards.json';
import { cardOfName } from './cardNames';

/**
 * The card model the camera runs: a YOLO detector exported twice from the same weights, as ONNX
 * for the web (`public/models/cards.onnx`) and as TensorFlow Lite for Android
 * (`assets/models/cards.tflite`). Swap those files and `assets/models/cards.json` together to
 * try another model.
 *
 * Today's model is sroot/lgd-cards-gen3 (YOLO11s, AGPL-3.0), a stand-in from the research spike
 * until a model with a looser license is trained.
 */
export interface CardModel {
  /** The card each of the model's classes stands for, in output order. */
  readonly classes: readonly Card[];
  /**
   * The square side, in pixels, frames are scaled to. A card's corner index needs about 25 to
   * 30 pixels at this size to be read reliably, so the phone must be held close. The Android
   * file is exported at this size.
   */
  readonly inputSize: number;
  /**
   * A card counts in a look when its best box scores at least this. Low, as YOLO's own default
   * is: the vote across looks filters out the misreads it lets in.
   */
  readonly minScore: number;
}

/**
 * The camera looks at most this often. Cards sit still, so a few looks a second read them;
 * more would only heat the phone.
 */
export const LOOK_EVERY_MS = 300;

export const CARD_MODEL: CardModel = {
  classes: info.names.map(cardOfName),
  inputSize: 416,
  minScore: 0.25,
};
