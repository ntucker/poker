import type { Hand } from '../hands/cards';
import type { JudgedTable } from '../opponents/traits';
import type { PlayedTable } from '../table/hand';
import { seatsBehind } from '../table/position';
import { situationOf, type Situation } from '../table/situation';
import { hasDecision, raiserOf, type PreflopInput } from './decide';
import { isStackDepth } from './policy';

/**
 * What the player set by tapping a line of the answer, as the page's search params. Kept apart
 * from what happened at the table, so the one tap and the seat walk read them the same way.
 * The raiser's habit is not one: it is a trait of their seat, kept with the table.
 */
export interface SetReads {
  readonly stack?: string;
}

/**
 * The one builder of a pre-flop answer's input, for both the one tap and the seat walk, so the
 * two never drift. `undefined` when the player has no choice in `situation`.
 */
export function preflopInput(
  hand: Hand,
  table: JudgedTable,
  situation: Situation,
  reads: SetReads,
): PreflopInput | undefined {
  if (!hasDecision(situation, table.players)) return undefined;
  const raiser = raiserOf({ situation });
  return {
    hand,
    players: table.players,
    situation,
    seatsBehind: seatsBehind(table),
    stack: isStackDepth(reads.stack) ? reads.stack : undefined,
    raises: raiser === undefined ? undefined : table.traits[raiser]?.raises,
  };
}

/**
 * The answer's input from the seats entered so far: the player's next turn, as if every seat
 * still to act before them folds. `undefined` without a hand, or when the player has no choice
 * left this round.
 */
export function walkInput(
  cards: Hand | undefined,
  table: PlayedTable & JudgedTable,
  reads: SetReads,
): PreflopInput | undefined {
  const situation = situationOf(table.hand, table);
  return cards && situation && preflopInput(cards, table, situation, reads);
}
