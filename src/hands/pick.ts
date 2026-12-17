import { handKey, handOf, type Card, type Hand, type Rank } from './cards';

/**
 * The cards picked so far on the lookup screen: none, one rank, or a whole
 * starting hand. It travels in the page's `hand` search param as "", "7",
 * "76s" or "76o", so a picked hand can be linked to and survives a reload.
 */
export interface Pick {
  readonly ranks: readonly Rank[];
  readonly suited: boolean;
}

export const EMPTY_PICK: Pick = { ranks: [], suited: true };

const PARAM = /^([AKQJT2-9]{0,2})([so]?)$/;

export function parsePick(param: unknown): Pick {
  const match = typeof param === 'string' ? PARAM.exec(param) : null;
  if (!match) return EMPTY_PICK;
  return { ranks: [...match[1]!] as Rank[], suited: match[2] !== 'o' };
}

export function formatPick(pick: Pick): string {
  const hand = pickedHand(pick);
  if (hand) return handKey(hand);
  return pick.ranks.join('') + (pick.suited ? '' : 'o');
}

/** The `hand` search param that opens a page on this hand. */
export function handParam(hand: Hand): string {
  return handKey(hand);
}

/** A whole starting hand as a pick, as if both ranks had been tapped. */
export function pickOf(hand: Hand): Pick {
  return { ranks: [hand.high, hand.low], suited: hand.suited };
}

/** The starting hand once both ranks are picked. */
export function pickedHand(pick: Pick): Hand | undefined {
  const [a, b] = pick.ranks;
  return a && b ? handOf(a, b, pick.suited) : undefined;
}

/** Tapping a rank: the first fills the first card, the second the other; a third starts over. */
export function withRank(pick: Pick, rank: Rank): Pick {
  return { ...pick, ranks: pick.ranks.length === 1 ? [pick.ranks[0]!, rank] : [rank] };
}

/** Tapping a picked card puts it back. */
export function withoutCard(pick: Pick, index: number): Pick {
  return { ...pick, ranks: pick.ranks.filter((_, i) => i !== index) };
}

/**
 * Cards to draw for the pick, with suits that show suited or not: spades for
 * both when suited, spades and hearts when not.
 */
export function pickCards(pick: Pick): readonly (Card | undefined)[] {
  const [a, b] = pick.ranks;
  const pair = a !== undefined && a === b;
  return [a && { rank: a, suit: 's' }, b && { rank: b, suit: pick.suited && !pair ? 's' : 'h' }];
}
