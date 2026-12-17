import { CHART, handKey, handOf, RANKS, TOTAL_DEALS, type Hand } from './cards';

/**
 * The 1,326 two-card holdings, each a pair of evaluator card numbers (`suit * 13 + rank`, see
 * `math/evaluate.ts`), lower number first. A holding's index is its place in `HOLDINGS`.
 */
export const HOLDINGS: readonly (readonly [number, number])[] = Array.from({ length: 52 }, (_, a) =>
  Array.from({ length: 51 - a }, (_, i) => [a, a + 1 + i] as const),
).flat();
if (HOLDINGS.length !== TOTAL_DEALS) throw new Error('HOLDINGS must hold every two-card deal');

/** The 169 starting hands in chart order: the index `HAND_OF_HOLDING` refers to. */
export const HANDS: readonly Hand[] = CHART.flat();

const HAND_INDEX = new Map(HANDS.map((hand, index) => [handKey(hand), index]));

/** A starting hand's place in `HANDS`. */
export function handIndex(hand: Hand): number {
  return HAND_INDEX.get(handKey(hand))!;
}

/** For each holding, the place in `HANDS` of the starting hand it makes. */
export const HAND_OF_HOLDING: Int16Array = Int16Array.from(HOLDINGS, ([a, b]) => {
  // Evaluator rank 12 is the ace, RANKS[0].
  const rank = (card: number) => RANKS[12 - (card % 13)]!;
  return handIndex(handOf(rank(a), rank(b), Math.floor(a / 13) === Math.floor(b / 13)));
});

/** For each place in `HANDS`, the holdings that make that hand: 6, 4 or 12. */
export const HOLDINGS_OF_HAND: readonly (readonly number[])[] = HANDS.map((_, hand) =>
  HOLDINGS.flatMap((_, holding) => (HAND_OF_HOLDING[holding] === hand ? [holding] : [])),
);

/** Whether the holding uses any of `cards` (evaluator numbers). */
export function holdsAny(holding: number, cards: readonly number[]): boolean {
  const [a, b] = HOLDINGS[holding]!;
  return cards.includes(a) || cards.includes(b);
}
