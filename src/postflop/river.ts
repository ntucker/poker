import type { Decision } from '../decision/decision';
import { BLUFFS_BIG, type JudgedTable, type SeatTraits } from '../opponents/traits';
import { potOf, potSteps } from '../outs/price';
import { seatsIn, type PlayedTable } from '../table/hand';
import { HERO } from '../table/table';
import {
  decideFacingBet,
  neededAgainst,
  type FacingBetFactorId,
  type FacingBetFactorResult,
  type FacingBetInput,
} from './decide';
import type { Showdown } from './range';

/** The board length the river answers on. */
export const RIVER_BOARD = 5;

/** What the player said about a river bet: whether only the two are left, which seat bet, the pot. */
type BetParams = Readonly<Partial<Record<'twoLeft' | 'bettor' | 'pot', string>>>;

/**
 * Whether the bet comes from the one other player still in: `known` when the walk leaves only
 * one, else what the player said, or `unasked`. Asked on a river reached from the street row,
 * where nothing after the flop was entered.
 */
type TwoLeft = 'known' | 'yes' | 'no' | 'unasked';

/** What a tap on a line of the answer saves: the pot as a page param, or the bettor's habit. */
type FlipSave =
  | { readonly pot: string }
  | { readonly traits: { readonly seat: number; readonly traits: SeatTraits } };

export interface BetAnswer {
  readonly input: FacingBetInput;
  readonly decision: Decision<FacingBetInput, FacingBetFactorId>;
  /** The pots the slider offers, in calls. */
  readonly steps: readonly number[];
  /** The exact pot that pays a call at the habit used; none when no pot does. */
  readonly needed?: number;
  /** The seats to ask "Which seat bet?" about; none when not asked. */
  readonly whichSeat?: readonly number[];
  readonly canFlip: (result: FacingBetFactorResult) => boolean;
  readonly saveFor: (flipped: FacingBetInput) => FlipSave;
}

export interface RiverState {
  readonly twoLeft: TwoLeft;
  /** The seat that bet, once known. */
  readonly bettor?: number;
  /** The answer, once the cards are in and only two players are left. */
  readonly answer?: BetAnswer;
}

/**
 * The answer to a big river bet the walk recorded: from `bettor`, the one other player still in,
 * so nothing about who is left or who bet is asked.
 */
export function walkedBetAnswer(
  pot: string | undefined,
  showdown: Showdown,
  bettor: number,
  table: JudgedTable,
): BetAnswer {
  return betAnswer(
    { showdown, multiple: potOf(pot), bluffsBig: table.traits[bettor]?.bluffsBig },
    bettor,
    [bettor],
  );
}

/**
 * Where a bet on a river reached from the street row stands: from the page's params, the table, and the player's showdown
 * against the bettor's range once the cards make a deal. The table must be the saved one: a
 * stand-in has no walk or habits to read, and nothing may be saved on its seats.
 */
export function riverState(
  params: BetParams,
  showdown: Showdown | undefined,
  table: PlayedTable & JudgedTable,
): RiverState {
  const others = seatsIn(table.hand, table).filter((seat) => seat !== HERO);
  const twoLeft: TwoLeft =
    others.length === 1
      ? 'known'
      : params.twoLeft === 'yes' || params.twoLeft === 'no'
        ? params.twoLeft
        : 'unasked';
  const named = Number(params.bettor);
  const bettor =
    params.bettor && others.includes(named) ? named : others.length === 1 ? others[0] : undefined;
  const headsUp = twoLeft === 'known' || twoLeft === 'yes';
  return {
    twoLeft,
    bettor,
    answer:
      showdown && headsUp
        ? betAnswer(
            {
              showdown,
              multiple: potOf(params.pot),
              bluffsBig: bettor === undefined ? undefined : table.traits[bettor]?.bluffsBig,
            },
            bettor,
            others,
          )
        : undefined,
  };
}

function betAnswer(
  input: FacingBetInput,
  /** The seat a flip of the habit is saved on; none while there is none to save it on. */
  bettor: number | undefined,
  others: readonly number[],
): BetAnswer {
  const exact = neededAgainst(input.showdown, input.bluffsBig ?? BLUFFS_BIG.fallback);
  const needed = Number.isFinite(exact) ? exact : undefined;
  const steps = potSteps(Math.max(needed ?? 0, input.multiple ?? 0));
  const decision = decideFacingBet(input, steps);
  const isHabit = (result: FacingBetFactorResult) => result.factor.id === BLUFFS_BIG.id;
  const habitFlips = decision.factors.some((result) => isHabit(result) && result.flips.length > 0);
  return {
    input,
    decision,
    steps,
    needed,
    // Asked only while the habit flips the answer and the walk leaves a choice of seat.
    whichSeat: habitFlips && others.length > 1 ? others : undefined,
    // The habit is saved on the bettor's seat, so it waits for the seat.
    canFlip: (result) => !isHabit(result) || bettor !== undefined,
    saveFor(flipped) {
      // A flip changes one factor: the habit, saved on the bettor's seat, or the pot.
      return flipped.bluffsBig !== input.bluffsBig && bettor !== undefined
        ? { traits: { seat: bettor, traits: { bluffsBig: flipped.bluffsBig } } }
        : { pot: String(flipped.multiple) };
    },
  };
}
