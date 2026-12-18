import {
  decisionOf,
  valueOf,
  type Decision,
  type Factor,
  type Verdict,
} from '../decision/decision';
import { pays, potMultiple } from '../price/price';
import {
  FLOP_UNSEEN,
  neededFor,
  outcomes,
  pricedCards,
  TURN_UNSEEN,
  type CardsSeen,
} from './draws';

/**
 * A draw to price: its outs, the unseen cards the next card comes from (the flop's 47 or the
 * turn's 46), and, when the screen has them, the pot as a multiple of the call and how many of
 * the outs win.
 */
export interface DrawInput {
  readonly outs: number;
  readonly unseen: number;
  readonly multiple?: number;
  /** Fewer than `outs` when only the best of them are counted as winning. */
  readonly winning?: number;
  /** The cards the call sees; the next one when left out. */
  readonly cards?: CardsSeen;
}

/** What a screen knows about a draw; `decideDraw` fills in the rest. */
export interface DrawQuery {
  readonly outs: number;
  /** Unseen cards; leave out when the street is unknown (see `decideDraw`). */
  readonly unseen?: number;
  readonly multiple?: number;
  /** The pot multiples the screen offers, low to high; 1 to 30 in tenths when left out. */
  readonly potSteps?: readonly number[];
  /**
   * When the outs make different hands, the count with only the best hands winning, then the
   * next best added, and so on, ending with `outs`: 9 then 12 for a flush and a pair of aces.
   */
  readonly winningSteps?: readonly number[];
  /**
   * The cards the call sees: 2 on a flop where no one else can bet again, the next one when left
   * out. `either` on a flop where that is not known: the answer prices the next card and, when
   * seeing both would change it, says so in a line.
   */
  readonly cards?: CardsSeen | 'either';
}

/**
 * What can flip a draw's answer: the cards the call sees, the pot multiple, and how many of the
 * outs win.
 */
export interface DrawFactors {
  readonly cardsSeen: CardsSeen;
  readonly potMultiple: number;
  readonly winningOuts: number;
}
/** A draw priced without two or more `winningSteps` or `cards: 'either'` lists only the pot. */
export type PotFactors = Pick<DrawFactors, 'potMultiple'>;
/**
 * The facts behind a draw's answer. `needed` is the break-even pot multiple for the cards the
 * answer prices (`cards`, 1 or 2) from the query's unseen count; `flopNeeded` and `turnNeeded`
 * are the next card's on each street whatever the query says.
 */
export type DrawFactId = 'needed' | 'cards' | 'flopNeeded' | 'turnNeeded';
export type DrawDecision = Decision<DrawInput, DrawFactors, DrawFactId>;
export type PotDecision = Decision<DrawInput, PotFactors, DrawFactId>;

/** 1 to 30 in steps of 0.1, built from integers so each value is the literal it reads as. */
const MULTIPLES = Array.from({ length: 291 }, (_, i) => (10 + i) / 10);

/**
 * How many of the outs win. The answer assumes all of them ("if these cards win"); the flip says
 * what to do when only the better hands among them would.
 */
function winningOuts(steps: readonly number[]): Factor<DrawInput, number, 'winningOuts'> {
  return {
    id: 'winningOuts',
    values: steps,
    ordered: true,
    fallback: steps.at(-1)!,
    get(input) {
      return input.winning;
    },
    set(input, winning) {
      return { ...input, winning };
    },
  };
}

/**
 * Whether the call sees one card or both. Unset it is the next card alone: what every call
 * sees, while both need a call no one can bet after.
 */
const CARDS_SEEN: Factor<DrawInput, CardsSeen, 'cardsSeen'> = {
  id: 'cardsSeen',
  values: [1, 2],
  ordered: true,
  fallback: 1,
  // A line only where it changes the answer: anywhere else it is noise.
  onlyWhenFlips: true,
  get(input) {
    return input.cards;
  },
  set(input, cards) {
    return { ...input, cards };
  },
};

/**
 * The answer for a draw: call or fold at the price, and what would flip it: the pot multiple,
 * and, given `winningSteps`, how many of the outs win. With no street known it prices the flop,
 * whose multiple is the larger, so the answer is safe on the turn too. With `cards: 'either'`
 * it also lists seeing both cards, first, where that changes the answer. It lists how many of
 * the outs win only with two or more `winningSteps`, since one step leaves nothing to flip.
 * Called without `winningSteps` or `either`, it is typed as listing only the pot, so words for
 * the pot alone fit it.
 */
export function decideDraw(
  query: DrawQuery & { readonly winningSteps?: undefined; readonly cards?: CardsSeen },
): PotDecision;
export function decideDraw(query: DrawQuery): DrawDecision;
export function decideDraw({
  outs,
  unseen = FLOP_UNSEEN,
  multiple,
  potSteps = MULTIPLES,
  winningSteps = [],
  cards,
}: DrawQuery): PotDecision | DrawDecision {
  const pot = potMultiple<DrawInput>(multiple, potSteps);
  const winning = winningOuts(winningSteps.length > 0 ? winningSteps : [outs]);
  const decide = (input: DrawInput): Verdict => {
    const { wins, losses } = outcomes(
      valueOf(winning, input),
      input.unseen,
      valueOf(CARDS_SEEN, input),
    );
    return { action: pays(valueOf(pot, input), wins, losses) ? 'call' : 'fold' };
  };
  // `either` leaves the cards unset, so the factor tries both.
  const seen = cards === 'either' ? undefined : cards;
  return decisionOf<DrawInput, DrawFactors, DrawFactId>(
    decide,
    { outs, unseen, multiple, cards: seen },
    [
      ...(cards === 'either' ? [CARDS_SEEN] : []),
      pot,
      // One count of winning outs leaves nothing to flip, so it is left out.
      ...(winning.values.length > 1 ? [winning] : []),
    ],
    {
      needed: neededFor(outs, unseen, pricedCards(cards)),
      cards: pricedCards(cards),
      flopNeeded: neededFor(outs, FLOP_UNSEEN),
      turnNeeded: neededFor(outs, TURN_UNSEEN),
    },
  );
}
