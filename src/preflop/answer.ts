import type { FactorResult } from '../decision/decision';
import type { Hand } from '../hands/cards';
import { lastRaise, type HandState, type PlayedTable } from '../table/hand';
import { canSetFactor, canSetInWalk, type PreflopInput } from './decide';
import { walkInput } from './input';
import { TAP_PARAMS, tapInput, tapParams, type PageParams, type TapParams } from './tap';

/** The answer on the table screen, and what a tap on one of its lines may set. */
export interface PreflopAnswer {
  readonly input: PreflopInput;
  readonly canFlip: (result: FactorResult<PreflopInput, unknown>) => boolean;
  /** The params that open the page on a flip's input. */
  readonly paramsFor: (flipped: PreflopInput) => Partial<PageParams>;
}

/**
 * Where the answer comes from: the one tap before any seat is entered (with no tap set, "Nobody
 * in", what the walk assumes too), and the walk once it starts. `undefined` without cards or a
 * choice to make.
 */
export function preflopAnswer(
  params: TapParams,
  cards: Hand | undefined,
  table: PlayedTable,
): PreflopAnswer | undefined {
  if (table.hand.stages.preflop.length === 0) {
    const tapped = tapInput(params, cards, table);
    if (tapped) return { input: tapped, canFlip: canSetFactor, paramsFor: tapParams };
  }
  const walked = walkInput(cards, table, params);
  if (!walked) return undefined;
  return {
    input: walked,
    canFlip: canSetInWalk,
    paramsFor: ({ stack, raises }) => ({ stack, raises }),
  };
}

/**
 * The params to change once the walk goes from `before` to `after`: a seat entered replaces the
 * tap, and the raiser's habit goes once the raiser does. Only clears, so a write that lands after
 * a newer choice (the save is awaited) can't put back an older value; the stacks are left alone.
 */
export function paramsAfterWalk(before: HandState, after: HandState): Partial<PageParams> {
  const sameRaiser = lastRaise(before)?.seat === lastRaise(after)?.seat;
  return {
    before: undefined,
    callers: undefined,
    size: undefined,
    ...(sameRaiser ? {} : { raises: undefined }),
  };
}

/** Every param, cleared. */
export function clearedParams(): PageParams {
  return Object.fromEntries(TAP_PARAMS.map((name) => [name, undefined])) as PageParams;
}
