import type { Hand } from '../hands/cards';
import { seatsBehind } from '../table/position';
import { callersIn, heroInAtStart, isRaised, type Situation } from '../table/situation';
import { isRaiseSize } from '../table/size';
import type { Table } from '../table/table';
import { hasDecision, type PreflopInput } from './decide';
import { RAISES_LEVELS, STACK_DEPTHS, type RaisesLevel, type StackDepth } from './policy';

/** The three one-tap answers to "What happened before you?". */
export const ONE_TAPS = ['unopened', 'callers', 'raise'] as const;
export type OneTap = (typeof ONE_TAPS)[number];

/**
 * The page's search params for a one-tap answer: the tap, and each input the player set by
 * tapping a line of the answer. All are optional; an unset input takes the rules' fallback.
 */
export interface TapParams {
  readonly before?: string;
  readonly callers?: string;
  readonly size?: string;
  readonly stack?: string;
  readonly raises?: string;
}

/** The names of the params, so a screen can clear them. */
export const TAP_PARAMS = ['before', 'callers', 'size', 'stack', 'raises'] as const;

/**
 * Whether the tap can describe what happened before the player in their seat: callers and
 * raises need a seat that acts before them, and the big blind has no choice when nobody came in.
 */
export function canTap(tap: OneTap, table: Table): boolean {
  if (tap !== 'unopened' && seatsBehind(table) === table.players - 1) return false;
  return hasDecision({ kind: tap, heroIn: heroInAtStart(table) }, table.players);
}

/** The tap in the params, when it can happen in the player's seat. */
export function chosenTap(params: TapParams, table: Table): OneTap | undefined {
  const tap = ONE_TAPS.find((t) => t === params.before);
  return tap && canTap(tap, table) ? tap : undefined;
}

/** The answer's input for the params, or `undefined` until a possible tap and a hand are set. */
export function tapInput(
  params: TapParams,
  hand: Hand | undefined,
  table: Table,
): PreflopInput | undefined {
  const tap = chosenTap(params, table);
  if (!hand || !tap) return undefined;
  return {
    hand,
    players: table.players,
    situation: situationOf(tap, params, table),
    seatsBehind: seatsBehind(table),
    stack: STACK_DEPTHS.find((s): s is StackDepth => s === params.stack),
    raises: RAISES_LEVELS.find((r): r is RaisesLevel => r === params.raises),
  };
}

function situationOf(tap: OneTap, params: TapParams, table: Table): Situation {
  const heroIn = heroInAtStart(table);
  const callers = countOf(params.callers, table);
  switch (tap) {
    case 'unopened':
      return { kind: tap, heroIn };
    case 'callers':
      return { kind: tap, heroIn, count: callers === 0 ? undefined : callers };
    case 'raise':
      return {
        kind: tap,
        heroIn,
        callers,
        size: isRaiseSize(params.size) ? params.size : undefined,
      };
  }
}

/** A count of other players at the table, from a param. */
function countOf(param: string | undefined, table: Table): number | undefined {
  const count = Number(param);
  return param && Number.isInteger(count) && count >= 0 && count < table.players
    ? count
    : undefined;
}

/** The params that open the page on `input`: what a tap on a line of the answer saves. */
export function tapParams(
  input: PreflopInput,
): Required<Record<keyof TapParams, string | undefined>> {
  const { situation } = input;
  const callers = callersIn(situation);
  return {
    before: situation.kind,
    callers: callers === undefined ? undefined : String(callers),
    size: isRaised(situation) ? situation.size : undefined,
    stack: input.stack,
    raises: input.raises,
  };
}
