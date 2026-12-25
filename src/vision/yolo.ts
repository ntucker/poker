import type { Card } from '../hands/cards';

/** Boxes that overlap more than this share one card corner, so only the best of them counts. */
const SAME_CORNER = 0.5;

/** How much two boxes overlap: their shared area over their combined area (0 to 1). */
function overlap(output: Float32Array, count: number, a: number, b: number): number {
  'worklet';
  const edges = (box: number) => {
    const [x, y, w, h] = [0, 1, 2, 3].map((row) => output[row * count + box]!);
    return { left: x! - w! / 2, right: x! + w! / 2, top: y! - h! / 2, bottom: y! + h! / 2 };
  };
  const p = edges(a);
  const q = edges(b);
  const width = Math.max(0, Math.min(p.right, q.right) - Math.max(p.left, q.left));
  const height = Math.max(0, Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top));
  const shared = width * height;
  const area = (e: typeof p) => (e.right - e.left) * (e.bottom - e.top);
  return shared / (area(p) + area(q) - shared);
}

/**
 * The cards in one output of a YOLO detection model without NMS: a `[4 + classes, boxes]`
 * tensor, row-major, where each column is one candidate box (centre x, centre y, width, height,
 * then a score per class). Each box counts as its best class only, and of boxes on the same
 * spot only the best scoring one counts, so a corner that scores as both 6♥ and 9♥ gives one
 * card. The model finds each card's corner index, so one card can show up in two corners; a
 * card counts once. Boxes under `minScore` are ignored. A worklet, so Android can run it on the
 * camera's thread.
 */
export function cardsOfYolo(
  output: Float32Array,
  classes: readonly Card[],
  minScore: number,
): Card[] {
  'worklet';
  const count = output.length / (4 + classes.length);
  if (!Number.isInteger(count)) {
    throw new RangeError(
      `An output of ${output.length} values doesn't fit ${classes.length} classes`,
    );
  }
  const found: { box: number; card: number; score: number }[] = [];
  for (let box = 0; box < count; box++) {
    let card = 0;
    for (let c = 1; c < classes.length; c++) {
      if (output[(4 + c) * count + box]! > output[(4 + card) * count + box]!) card = c;
    }
    const score = output[(4 + card) * count + box]!;
    if (score >= minScore) found.push({ box, card, score });
  }
  found.sort((a, b) => b.score - a.score);
  const kept: number[] = [];
  const cards = new Set<number>();
  for (const { box, card } of found) {
    if (kept.some((other) => overlap(output, count, box, other) > SAME_CORNER)) continue;
    kept.push(box);
    cards.add(card);
  }
  return [...cards].map((c) => classes[c]!);
}
