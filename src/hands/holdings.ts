import { handIndex, handOfCards, HANDS, TOTAL_DEALS } from './cards';
import { cardOfNumber } from './math/evaluate';

/**
 * The 1,326 two-card holdings, each a pair of evaluator card numbers (see `math/evaluate.ts`),
 * lower number first. A holding's index is its place in `HOLDINGS`.
 */
export const HOLDINGS: readonly (readonly [number, number])[] = Array.from({ length: 52 }, (_, a) =>
  Array.from({ length: 51 - a }, (_, i) => [a, a + 1 + i] as const),
).flat();
if (HOLDINGS.length !== TOTAL_DEALS) throw new Error('HOLDINGS must hold every two-card deal');

/** For each holding, the place in `HANDS` of the starting hand it makes. */
export const HAND_OF_HOLDING: Int16Array = Int16Array.from(HOLDINGS, ([a, b]) =>
  handIndex(handOfCards(cardOfNumber(a), cardOfNumber(b))),
);

/** For each place in `HANDS`, the holdings that make that hand: 6, 4 or 12. */
export const HOLDINGS_OF_HAND: readonly (readonly number[])[] = (() => {
  const byHand = HANDS.map((): number[] => []);
  HAND_OF_HOLDING.forEach((hand, holding) => byHand[hand]!.push(holding));
  return byHand;
})();

/** Whether the holding uses any of `cards` (evaluator numbers). */
export function holdsAny(holding: number, cards: readonly number[]): boolean {
  const [a, b] = HOLDINGS[holding]!;
  return cards.includes(a) || cards.includes(b);
}
