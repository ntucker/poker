import type { FactorResult } from '../decision/decision';
import type { Hand } from '../hands/cards';
import { lastRaise, type HandState, type PlayedTable } from '../table/hand';
import { canSetFactor, canSetInWalk, type PreflopInput } from './decide';
import { walkInput } from './input';
import { TAP_PARAMS, tapInput, tapParams, type TapParams } from './tap';

/** The page's params, every one named, so that setting them clears those left undefined. */
export type PageParams = Required<Record<keyof TapParams, string | undefined>>;

/** The answer on the table screen, and what a tap on one of its lines may set. */
export interface PreflopAnswer {
  readonly input: PreflopInput;
  readonly canFlip: (result: FactorResult<PreflopInput, unknown>) => boolean;
  /** The params that open the page on a flip's input. */
  readonly paramsFor: (flipped: PreflopInput) => Partial<PageParams>;
}

/**
 * Where the answer comes from: the one tap is the shortcut before any seat is entered; once the
 * walk starts, or with no tap, the walk answers. `undefined` without cards or a choice to make.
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
 * The params once the walk goes from `before` to `after`: a seat entered replaces the tap, the
 * stacks carry over, and the raiser's habit stays only while the raiser does.
 */
export function paramsAfterWalk(
  params: TapParams,
  before: HandState,
  after: HandState,
): PageParams {
  const sameRaiser = lastRaise(before)?.seat === lastRaise(after)?.seat;
  return {
    ...clearedParams(),
    stack: params.stack,
    raises: sameRaiser ? params.raises : undefined,
  };
}

/** Every param, cleared. */
export function clearedParams(): PageParams {
  return Object.fromEntries(TAP_PARAMS.map((name) => [name, undefined])) as PageParams;
}
