import { dealOf, parseCards } from '../hands/exactCards';
import type { JudgedTable } from '../opponents/traits';
import { potOf } from '../outs/price';
import { seatsIn, type PlayedTable } from '../table/hand';
import { HERO } from '../table/table';
import type { FacingBetInput } from './decide';
import { showdownOf } from './range';

/**
 * The page's search params on the river: the exact cards, whether only the player and the
 * bettor are left, which seat bet, and the pot in calls.
 */
export const RIVER_PARAMS = ['hole', 'board', 'twoLeft', 'bettor', 'pot'] as const;
export type RiverParams = Readonly<Partial<Record<(typeof RIVER_PARAMS)[number], string>>>;

/**
 * Whether the bet comes from the one other player still in: `known` when the walk leaves only
 * one, else what the player said, or `unasked`. Folds after the flop aren't entered, so more
 * than one other player left before the flop needs the player's word.
 */
export type TwoLeft = 'known' | 'yes' | 'no' | 'unasked';

export interface RiverState {
  /** Whether the cards make a deal on the river: two hole cards and five on the board. */
  readonly dealt: boolean;
  readonly twoLeft: TwoLeft;
  /** The other players the walk leaves in, any of whom may have bet. */
  readonly others: readonly number[];
  /** The seat that bet, once known. */
  readonly bettor?: number;
  /** The answer's input, once the cards are in and only two players are left. */
  readonly input?: FacingBetInput;
}

/** Where a bet on the river stands, from the page's params and the table. */
export function riverState(params: RiverParams, table: PlayedTable & JudgedTable): RiverState {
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
  const deal = dealOf(parseCards(params.hole), parseCards(params.board), [5]);
  const headsUp = twoLeft === 'known' || twoLeft === 'yes';
  return {
    dealt: deal !== undefined,
    twoLeft,
    others,
    bettor,
    input:
      deal && headsUp
        ? {
            showdown: showdownOf(deal),
            multiple: potOf(params.pot),
            bluffsBig: bettor === undefined ? undefined : table.traits[bettor]?.bluffsBig,
          }
        : undefined,
  };
}
