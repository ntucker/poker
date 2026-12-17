import type { FactorResult } from '../decision/decision';
import type { Hand } from '../hands/cards';
import type { HandState } from '../table/hand';
import { seatsBehind } from '../table/position';
import { situationOf, type Situation } from '../table/situation';
import type { Table } from '../table/table';
import { hasDecision, type PreflopFactorId, type PreflopInput } from './decide';
import { isRaisesLevel, isStackDepth } from './policy';

/**
 * What the player set by tapping a line of the answer, as the page's search params. Kept apart
 * from what happened at the table, so the one tap and the seat walk read them the same way.
 */
export interface SetReads {
  readonly stack?: string;
  readonly raises?: string;
}

/**
 * The one builder of a pre-flop answer's input, for both the one tap and the seat walk, so the
 * two never drift. `undefined` when the player has no choice in `situation`.
 */
export function preflopInput(
  hand: Hand,
  table: Table,
  situation: Situation,
  reads: SetReads,
): PreflopInput | undefined {
  if (!hasDecision(situation, table.players)) return undefined;
  return {
    hand,
    players: table.players,
    situation,
    seatsBehind: seatsBehind(table),
    stack: isStackDepth(reads.stack) ? reads.stack : undefined,
    raises: isRaisesLevel(reads.raises) ? reads.raises : undefined,
  };
}

/**
 * The answer's input from the seats entered so far: the player's next turn, as if every seat
 * still to act before them folds. `undefined` without a hand, or when the player has no choice
 * left this round.
 */
export function walkInput(
  hand: Hand | undefined,
  table: Table,
  actions: HandState,
  reads: SetReads,
): PreflopInput | undefined {
  const situation = situationOf(actions, table);
  return hand && situation && preflopInput(hand, table, situation, reads);
}

/**
 * Whether a tap on a line of a walked answer can set its factor: only what the walk doesn't
 * say, the stacks and the raiser's habit. The callers, the raise size and the players behind
 * come from the seats entered.
 */
export function canSetInWalk(result: FactorResult<PreflopInput, unknown>): boolean {
  const id = result.factor.id as PreflopFactorId;
  return id === 'stack' || id === 'raises';
}
