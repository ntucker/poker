import type { Decision, FactorResult } from '../decision/decision';
import type { Hand } from '../hands/cards';
import type { JudgedTable, SeatTraits } from '../opponents/traits';
import type { PlayedTable } from '../table/hand';
import { seatsBefore } from '../table/position';
import {
  canSetFactor,
  decidePreflop,
  isRaiserTrait,
  raiserOf,
  raiserTraits,
  type PreflopInput,
} from './decide';
import { walkInput } from './input';
import { TAP_PARAMS, tapInput, tapParams, type PageParams, type TapParams } from './tap';

/** What a tap on a line of the answer saves: page params, and a trait of the raiser's seat. */
export interface FlipSave {
  readonly params: Partial<PageParams>;
  readonly traits?: { readonly seat: number; readonly traits: SeatTraits };
}

/** The answer on the table screen, and what a tap on one of its lines may set. */
export interface PreflopAnswer {
  readonly input: PreflopInput;
  readonly decision: Decision<PreflopInput>;
  /**
   * The seats that may have made a one-tap raise, asked only while the raiser's habit could
   * change the answer or a seat is already chosen. `undefined` when not asked.
   */
  readonly whichSeat?: { readonly seats: readonly number[]; readonly chosen?: number };
  readonly canFlip: (result: FactorResult<PreflopInput, unknown>) => boolean;
  /** What to save so the page opens on a flip's input. */
  readonly saveFor: (flipped: PreflopInput) => FlipSave;
}

/**
 * Where the answer comes from: the one tap before any seat is entered (with no tap set, "Nobody
 * in", what the walk assumes too), and the walk once it starts. `undefined` without cards or a
 * choice to make.
 */
export function preflopAnswer(
  params: TapParams,
  cards: Hand | undefined,
  table: PlayedTable & JudgedTable,
): PreflopAnswer | undefined {
  if (table.hand.stages.preflop.length === 0) {
    const tapped = tapInput(params, cards, table);
    if (tapped) {
      const answer = answerOf(tapped, 'tap');
      return { ...answer, whichSeat: whichSeat(answer, table) };
    }
  }
  const walked = walkInput(cards, table, params);
  return walked && answerOf(walked, 'walk');
}

function answerOf(input: PreflopInput, from: 'tap' | 'walk'): PreflopAnswer {
  return {
    input,
    decision: decidePreflop(input),
    canFlip: canSetFactor(input, from),
    saveFor(flipped) {
      const raiser = raiserOf(flipped);
      const changed = raiserTraits(flipped);
      const same = Object.entries(changed).every(
        ([id, level]) => raiserTraits(input)[id as keyof SeatTraits] === level,
      );
      const traits = raiser === undefined || same ? undefined : { seat: raiser, traits: changed };
      const params = from === 'tap' ? tapParams(flipped) : { stack: flipped.stack };
      return { params, traits };
    },
  };
}

function whichSeat(
  { input, decision }: PreflopAnswer,
  table: JudgedTable,
): PreflopAnswer['whichSeat'] {
  const chosen = raiserOf(input);
  const matters = decision.factors.some((r) => isRaiserTrait(r) && r.flips.length > 0);
  if (chosen === undefined && !matters) return undefined;
  return { seats: seatsBefore(table), chosen };
}

/** The params to clear once a seat is entered: the walk replaces the tap; the stacks stay. */
export const PARAMS_AFTER_WALK: Partial<PageParams> = (({ stack, ...tap }) => tap)(clearedParams());

/** Every param, cleared. */
export function clearedParams(): PageParams {
  return Object.fromEntries(TAP_PARAMS.map((name) => [name, undefined])) as PageParams;
}
