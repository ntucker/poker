import type { Card } from '../hands/cards';

/**
 * The cards in one output of a YOLO detection model without NMS: a `[4 + classes, boxes]`
 * tensor, row-major, where each column is one candidate box (centre, size, then a score per
 * class). The model finds each card's corner index, so one card shows up as two to four boxes;
 * a card counts once, when its best box scores at least `minScore`. A worklet, so Android can
 * run it on the camera's thread.
 */
export function cardsOfYolo(
  output: Float32Array,
  classes: readonly Card[],
  minScore: number,
): Card[] {
  'worklet';
  const boxes = output.length / (4 + classes.length);
  if (!Number.isInteger(boxes)) {
    throw new RangeError(
      `An output of ${output.length} values doesn't fit ${classes.length} classes`,
    );
  }
  const cards: Card[] = [];
  classes.forEach((card, c) => {
    const row = (4 + c) * boxes;
    let best = 0;
    for (let i = row; i < row + boxes; i++) best = Math.max(best, output[i]!);
    if (best >= minScore) cards.push(card);
  });
  return cards;
}
