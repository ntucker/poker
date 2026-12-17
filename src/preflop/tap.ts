import type { Hand } from '../hands/cards';
import { seatsBefore, seatsBehind } from '../table/position';
import { callersIn, heroInAtStart, isRaised, raiserIn, type Situation } from '../table/situation';
import { isRaiseSize } from '../table/size';
import type { Table } from '../table/table';
import { hasDecision, possibleCallers, type PreflopInput } from './decide';
import { preflopInput } from './input';
import type { JudgedTable } from '../opponents/traits';

/** The three one-tap answers to "What happened before you?". */
export const ONE_TAPS = ['unopened', 'callers', 'raise'] as const;
export type OneTap = (typeof ONE_TAPS)[number];

/**
 * The page's search params for a one-tap answer: the tap, each input the player set by tapping a
 * line of the answer, and the seat that raised once the player says which. All are optional; an
 * unset input takes the rules' fallback.
 */
export const TAP_PARAMS = ['before', 'callers', 'size', 'stack', 'raiser'] as const;
export type TapParams = Readonly<Partial<Record<(typeof TAP_PARAMS)[number], string>>>;

/** The page's params, every one named, so that setting them clears those left undefined. */
export type PageParams = Required<Record<keyof TapParams, string | undefined>>;

/**
 * Whether the tap can describe what happened before the player in their seat: callers and
 * raises need a seat that acts before them, and the big blind has no choice when nobody came in.
 */
export function canTap(tap: OneTap, table: Table): boolean {
  if (tap !== 'unopened' && seatsBehind(table) === table.players - 1) return false;
  return hasDecision({ kind: tap, heroIn: heroInAtStart(table) }, table.players);
}

/**
 * The tap in the params, when it can happen in the player's seat. No tap (or one that isn't a
 * tap) reads as "Nobody in", which is what the walk assumes before any seat is entered, so the lit
 * button and the answer agree.
 */
export function chosenTap(params: TapParams, table: Table): OneTap | undefined {
  const tap = ONE_TAPS.find((t) => t === params.before) ?? 'unopened';
  return canTap(tap, table) ? tap : undefined;
}

/** The answer's input for the params, or `undefined` until a possible tap and a hand are set. */
export function tapInput(
  params: TapParams,
  hand: Hand | undefined,
  table: JudgedTable,
): PreflopInput | undefined {
  const tap = chosenTap(params, table);
  return hand && tap && preflopInput(hand, table, tapSituation(tap, params, table), params);
}

function tapSituation(tap: OneTap, params: TapParams, table: Table): Situation {
  const heroIn = heroInAtStart(table);
  const callers = numberOf(
    params.callers,
    possibleCallers({ kind: tap, heroIn }, table.players, seatsBehind(table)),
  );
  switch (tap) {
    case 'unopened':
      return { kind: tap, heroIn };
    case 'callers':
      return { kind: tap, heroIn, count: callers };
    case 'raise':
      return {
        kind: tap,
        heroIn,
        callers,
        size: isRaiseSize(params.size) ? params.size : undefined,
        raiser: numberOf(params.raiser, seatsBefore(table)),
      };
  }
}

/** A number from a param, when it is one of the possible ones. */
function numberOf(param: string | undefined, possible: readonly number[]): number | undefined {
  const count = Number(param);
  return param && possible.includes(count) ? count : undefined;
}

/** The params that open the page on `input`: what a tap on a line of the answer saves. */
export function tapParams(input: PreflopInput): PageParams {
  const { situation } = input;
  const callers = callersIn(situation);
  return {
    before: situation.kind,
    callers: optional(callers),
    size: isRaised(situation) ? situation.size : undefined,
    stack: input.stack,
    raiser: optional(raiserIn(situation)),
  };
}

function optional(value: number | undefined): string | undefined {
  return value === undefined ? undefined : String(value);
}
