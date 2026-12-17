import { sameCard, type Card, type Rank, type Suit } from './cards';

/**
 * Exact cards in a search param: two characters per card, rank then suit, with no separator,
 * such as "AhKd" or "Kh7h2c". The rank-only starting hand has its own format in `pick.ts`.
 */
const CARD = /[AKQJT2-9][shdc]/g;
const PARAM = /^(?:[AKQJT2-9][shdc])*$/;

/** The cards a param names, in order; a param that isn't all cards names none. */
export function parseCards(param: string | undefined): readonly Card[] {
  if (!param || !PARAM.test(param)) return [];
  return Array.from(param.matchAll(CARD), ([text]) => ({
    rank: text[0] as Rank,
    suit: text[1] as Suit,
  }));
}

export function formatCards(cards: readonly Card[]): string {
  return cards.map((card) => card.rank + card.suit).join('');
}

/** The player's two cards and the board, checked by `dealOf`. */
export interface Deal {
  readonly hole: readonly [Card, Card];
  readonly board: readonly Card[];
}

/**
 * The one rule exact cards follow, on every screen and in every URL: two hole cards, a board of
 * one of the lengths the screen supports, and no card twice. Anything else is not a deal, so the
 * screen shows the picker rather than an answer.
 */
export function dealOf(
  hole: readonly Card[],
  board: readonly Card[],
  boardLengths: readonly number[],
): Deal | undefined {
  const [a, b, ...extra] = hole;
  if (!a || !b || extra.length > 0 || !boardLengths.includes(board.length)) return undefined;
  const all = [...hole, ...board];
  const repeated = all.some((card, i) => all.findIndex((other) => sameCard(card, other)) !== i);
  return repeated ? undefined : { hole: [a, b], board };
}

/** Whether `card` is among `cards`: a card already dealt can't be picked again. */
export function holds(cards: readonly Card[], card: Card): boolean {
  return cards.some((other) => sameCard(other, card));
}
