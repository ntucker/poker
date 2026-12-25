import type { CardsSeen } from '../outs/draws';
import type { PotRange } from '../price/price';
import {
  act,
  allInSeats,
  currentStreet,
  seatsIn,
  streetActions,
  turnOf,
  type HandState,
  type SeatAction,
  type Street,
} from '../table/hand';
import { SMALL_BET_MOST_OF_POT } from '../table/size';
import { HERO, type Table } from '../table/table';

/** A turn after the flop the app has no answer for yet; the screen says which in one line. */
export type NoAdvice =
  /** Nothing owed: whether to bet, and how much. */
  | 'betFirst'
  /** A flop or turn bet with an all-in seat and two or more others in: the pots may differ. */
  | 'sidePot'
  /** A flop or turn bet while the player holds a pair of their own or better. */
  | 'pairOrBetter'
  /** A flop or turn bet while the player's cards already make a straight or better. */
  | 'madeHand'
  /** A flop or turn bet with no straight or flush to draw to. */
  | 'noDraw'
  /** A river bet with more than one other player still in. */
  | 'morePlayers'
  /** A river bet of half the pot or less: the river answer models a big bet. */
  | 'smallBet'
  /** A raise over a bet on the river. */
  | 'raise';

/**
 * What a flop or turn bet tells the draw's answer. On a street picked from the row nothing was
 * recorded, so it knows only the street.
 */
export interface DrawBet {
  /** The pots, in calls, the bet's recorded size allows; none when its size doesn't bound them. */
  readonly pots?: PotRange;
  /** Whether a seat with chips may act after the player on this street and raise the call. */
  readonly behind: boolean;
  /** The cards the call sees: the turn's one, both when no one else can bet, else `either`. */
  readonly cards: CardsSeen | 'either';
}

/** The player's turn after the flop, as the walk recorded it. */
export type Spot =
  | { readonly kind: 'noAdvice'; readonly why: NoAdvice }
  /** A flop or turn bet: the outs answer, once the cards show a draw. */
  | { readonly kind: 'drawBet'; readonly bet: DrawBet }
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
  const inHand = seatsIn(hand, table);
  if (street !== 'river') {
    // Heads-up, the part of a bet the caller can't match comes back: one pot.
    const allIn = allInSeats(hand, table);
    if (inHand.length > 2 && allIn.length > 0) return noAdvice('sidePot');
    const othersAllIn = inHand.every((seat) => seat === HERO || allIn.includes(seat));
    return {
      kind: 'drawBet',
      bet: {
        pots: potsOf(streetActions(hand, table)),
        behind: actsAfterCall(hand, table, street),
        cards: street === 'turn' ? 1 : othersAllIn ? 2 : 'either',
      },
    };
  }
  if (inHand.length > 2) return noAdvice('morePlayers');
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

/**
 * A flop or turn bet on a street picked from the row. Nothing about it was recorded, so the
 * answer names what it can't know: a raise from behind, and on the flop whether the call sees
 * both cards.
 */
export function rowDrawBet(street: Street): DrawBet {
  return { behind: true, cards: street === 'flop' ? 'either' : 1 };
}

/**
 * The pots the street's one bet allows, called in full by `k` seats before the player: the price
 * is the pot before the bet ÷ the bet, plus 1 + k. A small bet is at most `SMALL_BET_MOST_OF_POT`
 * of the pot, so the price is at least 3 + k; a big one is above 1 + k and below 3 + k.
 * None after a raise or an all-in bet, whose price the size doesn't bound. (A call all-in before
 * the player leaves a side pot, which gets no answer.)
 */
function potsOf(actions: readonly SeatAction[]): PotRange | undefined {
  const at = actions.findIndex((action) => action.kind === 'raise');
  const bet = actions[at];
  const after = actions.slice(at + 1);
  if (!bet || bet.size === undefined || bet.size === 'allIn') return undefined;
  if (after.some((action) => action.kind === 'raise')) return undefined;
  const k = after.filter((action) => action.kind === 'call').length;
  const atSmallCap = 1 / SMALL_BET_MOST_OF_POT + 1 + k;
  return bet.size === 'small' ? { low: atSmallCap } : { low: 1 + k, high: atSmallCap };
}

/** Whether, after the player calls, a seat still has a turn on this street. */
function actsAfterCall(hand: HandState, table: Table, street: Street): boolean {
  const called = act(hand, table, { kind: 'call' });
  return turnOf(called, table) !== undefined && currentStreet(called, table) === street;
}

function noAdvice(why: NoAdvice): Spot {
  return { kind: 'noAdvice', why };
}
