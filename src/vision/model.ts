import type { Card } from '../hands/cards';
import info from '../../assets/models/cards.json';
import { cardOfName } from './cardNames';
import { cardsOfYolo } from './yolo';

/**
 * The card model the camera runs: a YOLO detector exported twice from the same weights, as ONNX
 * for the web (`public/models/cards.onnx`) and as TensorFlow Lite for Android
 * (`assets/models/cards.tflite`). Both platforms scale frames to `inputSize` as RGB from 0 to 1
 * and hand the model's first output to `read`, so trying another model means swapping those
 * files and `assets/models/cards.json`, and, for a model that isn't YOLO, `read`: nothing outside
 * this file changes.
 *
 * Today's model is sroot/lgd-cards-gen3 (YOLO11s, AGPL-3.0), a stand-in from the research spike
 * until a model with a looser license is trained.
 */
export interface CardModel {
  /**
   * The square side, in pixels, frames are scaled to. A card's corner index needs about 25 to
   * 30 pixels at this size to be read reliably, so the phone must be held close. The Android
   * file is exported at this size.
   */
  readonly inputSize: number;
  /**
   * The cards in the model's first output, in no set order. A worklet, so Android can run it on
   * the camera's thread.
   */
  readonly read: (output: Float32Array) => Card[];
}

/**
 * The camera looks at most this often. Cards sit still, so a few looks a second read them;
 * more would only heat the phone.
 */
export const LOOK_EVERY_MS = 300;

/** The card each of the model's classes stands for, in output order. */
const CLASSES: readonly Card[] = info.names.map(cardOfName);

/**
 * A box counts when its best class scores at least this. Low, as YOLO's own default is: the
 * vote across looks filters out the misreads it lets in.
 */
const MIN_SCORE = 0.25;

function readYolo(output: Float32Array): Card[] {
  'worklet';
  return cardsOfYolo(output, CLASSES, MIN_SCORE);
}

export const CARD_MODEL: CardModel = { inputSize: 416, read: readYolo };
