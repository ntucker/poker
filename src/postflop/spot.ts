import { currentStreet, seatsIn, turnOf, type HandState } from '../table/hand';
import { HERO, type Table } from '../table/table';

/** A turn after the flop the app has no answer for yet; the screen says which in one line. */
export type NoAdvice =
  /** Nothing owed: whether to bet, and how much. */
  | 'betFirst'
  /** A bet on the flop or the turn (piece C answers draws). */
  | 'flopOrTurnBet'
  /** A river bet with more than one other player still in. */
  | 'morePlayers'
  /** A river bet of half the pot or less: the river answer models a big bet. */
  | 'smallBet'
  /** A raise over a bet on the river. */
  | 'raise';

/** The player's turn after the flop, as the walk recorded it. */
export type Spot =
  | { readonly kind: 'noAdvice'; readonly why: NoAdvice }
  /** An all-in river bet: the answer needs to know whether it is over half the pot. */
  | { readonly kind: 'askOverHalf'; readonly bettor: number }
  /** A big river bet from the one other player still in: the river answer. */
  | { readonly kind: 'riverBet'; readonly bettor: number };

/**
 * The player's turn after the flop in a walked hand, or `undefined` when it is not their turn
 * (another seat's, the walk is over, they folded or are all-in) or the hand is before the flop.
 * `overHalf` is the player's answer to "More than half the pot?" for an all-in river bet.
 */
export function spotOf(
  hand: HandState,
  table: Table,
  overHalf: 'yes' | 'no' | undefined,
): Spot | undefined {
  const turn = turnOf(hand, table);
  const street = currentStreet(hand, table);
  if (turn?.seat !== HERO || street === 'preflop') return undefined;
  if (!turn.owes) return noAdvice('betFirst');
  if (street !== 'river') return noAdvice('flopOrTurnBet');
  if (seatsIn(hand, table).length > 2) return noAdvice('morePlayers');
  const [bet, ...raises] = (hand.stages.river ?? []).filter((action) => action.kind === 'raise');
  if (raises.length > 0) return noAdvice('raise');
  // Owing on the river means a seat bet on it: blinds are owed only before the flop.
  const bettor = bet!.seat;
  if (bet!.size === 'big' || (bet!.size === 'allIn' && overHalf === 'yes')) {
    return { kind: 'riverBet', bettor };
  }
  if (bet!.size === 'allIn' && overHalf === undefined) return { kind: 'askOverHalf', bettor };
  return noAdvice('smallBet');
}

function noAdvice(why: NoAdvice): Spot {
  return { kind: 'noAdvice', why };
}
