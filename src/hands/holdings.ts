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

/** The place in `HOLDINGS` of the holding of two different cards (evaluator numbers). */
export function holdingIndex(a: number, b: number): number {
  const [low, high] = a < b ? [a, b] : [b, a];
  return low * 51 - (low * (low - 1)) / 2 + high - low - 1;
}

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

/**
 * For each pair of places in `HANDS`, how many pairs of their holdings share no card. Worked out
 * on first use (about 1.8M checks), not when the module loads.
 */
let MEETINGS: Uint8Array | undefined;
function meetingsTable(): Uint8Array {
  MEETINGS ??= countMeetings();
  return MEETINGS;
}

function countMeetings(): Uint8Array {
  const meetings = new Uint8Array(HANDS.length * HANDS.length);
  HOLDINGS_OF_HAND.forEach((mine, m) => {
    HOLDINGS_OF_HAND.forEach((theirs, t) => {
      let n = 0;
      for (const x of mine) {
        for (const y of theirs) if (!holdsAny(y, HOLDINGS[x]!)) n++;
      }
      meetings[m * HANDS.length + t] = n;
    });
  });
  return meetings;
}

/**
 * How many ways two starting hands (places in `HANDS`) can be dealt together from one deck:
 * how often they meet, so a random hand weighs each hand by this.
 */
export function meetings(mine: number, theirs: number): number {
  return meetingsTable()[mine * HANDS.length + theirs]!;
}
