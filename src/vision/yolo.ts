import type { Card } from '../hands/cards';

/** Boxes that overlap more than this share one card corner, so only the best of them counts. */
const SAME_CORNER = 0.5;

/** How much boxes `a` and `b` overlap: shared area over combined area, 0 to 1. */
function overlap(output: Float32Array, boxes: number, a: number, b: number): number {
  'worklet';
  const ax = output[a]!;
  const ay = output[boxes + a]!;
  const aw = output[2 * boxes + a]!;
  const ah = output[3 * boxes + a]!;
  const bx = output[b]!;
  const by = output[boxes + b]!;
  const bw = output[2 * boxes + b]!;
  const bh = output[3 * boxes + b]!;
  const width = Math.min(ax + aw / 2, bx + bw / 2) - Math.max(ax - aw / 2, bx - bw / 2);
  const height = Math.min(ay + ah / 2, by + bh / 2) - Math.max(ay - ah / 2, by - bh / 2);
  const shared = Math.max(0, width) * Math.max(0, height);
  return shared / (aw * ah + bw * bh - shared);
}

/**
 * The cards in one output of a YOLO detection model without NMS: a `[4 + classes, boxes]`
 * tensor, row-major, where each column is one candidate box (centre x, centre y, width, height,
 * then a score per class). Each box counts as its best class only, and of boxes on the same
 * spot only the best scoring one counts, so a corner that scores as both 6♥ and 9♥ gives one
 * card. The model finds each card's corner index, so one card can show up in two corners; a
 * card counts once. Boxes under `minScore`, or with no area, are ignored. A worklet, so Android
 * can run it on the camera's thread; it sticks to index loops for that runtime.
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
  // Each box's best class, for boxes that clear the score.
  const found: { box: number; classIndex: number; score: number }[] = [];
  for (let box = 0; box < boxes; box++) {
    // Written as a negation so a NaN width or height drops the box too.
    if (!(output[2 * boxes + box]! > 0 && output[3 * boxes + box]! > 0)) continue;
    let classIndex = 0;
    let score = output[4 * boxes + box]!;
    for (let c = 1; c < classes.length; c++) {
      const s = output[(4 + c) * boxes + box]!;
      if (s > score) {
        score = s;
        classIndex = c;
      }
    }
    if (score >= minScore) found.push({ box, classIndex, score });
  }
  // Best first; a box on the spot of a better one is the same corner and drops out.
  found.sort((a, b) => b.score - a.score);
  const kept: number[] = [];
  const cards: Card[] = [];
  for (let i = 0; i < found.length; i++) {
    const { box, classIndex } = found[i]!;
    let sameCorner = false;
    for (let k = 0; k < kept.length && !sameCorner; k++) {
      sameCorner = overlap(output, boxes, box, kept[k]!) > SAME_CORNER;
    }
    if (sameCorner) continue;
    kept.push(box);
    const card = classes[classIndex]!;
    if (cards.indexOf(card) < 0) cards.push(card);
  }
  return cards;
}
