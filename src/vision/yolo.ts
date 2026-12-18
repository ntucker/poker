import type { Card } from '../hands/cards';
import type { CardSighting } from './reader';

/**
 * The sightings in one output of a YOLO detection model without NMS: a `[4 + classes, boxes]`
 * tensor, row-major, where each column is one candidate box (centre, size, then a score per
 * class). The model finds each card's corner index, so one card shows up as two to four boxes;
 * a card counts once, at its best score. A worklet, so Android can run it on the camera's thread.
 */
export function sightingsOfYolo(
  output: Float32Array,
  classes: readonly Card[],
  minScore: number,
): CardSighting[] {
  'worklet';
  const boxes = output.length / (4 + classes.length);
  if (!Number.isInteger(boxes)) {
    throw new RangeError(
      `An output of ${output.length} values doesn't fit ${classes.length} classes`,
    );
  }
  const sightings: CardSighting[] = [];
  classes.forEach((card, c) => {
    const row = (4 + c) * boxes;
    let best = 0;
    for (let i = row; i < row + boxes; i++) best = Math.max(best, output[i]!);
    if (best >= minScore) sightings.push({ card, score: best });
  });
  return sightings;
}
