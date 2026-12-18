import {
  decisionOf,
  valueOf,
  type Decision,
  type AnyFactor,
  type AnyFactorResult,
  type Factor,
  type FactorId,
  type Verdict,
} from '../decision/decision';
import type { Hand } from '../hands/cards';
import type { PlayerCount } from '../players/players';
import {
  callersIn,
  isRaised,
  raiserIn,
  withCallers,
  type HeroIn,
  type Situation,
} from '../table/situation';
import { RAISE_SIZES, type RaiseSize } from '../table/size';
import { RAISES, RAISES_LEVELS, traitFactor, type RaisesLevel } from '../opponents/traits';
import { DEFAULT_STACK, openTo, reraiseTo, STACK_DEPTHS, type StackDepth } from './policy';
import { covers, handStrength, rulesFor, type HandStrength, type Rule } from './rules';

/**
 * Everything a pre-flop answer reads: the hand, the table, what happened before the player,
 * and what the player knows of the stacks and the raiser.
 */
export interface PreflopInput {
  readonly hand: Hand;
  readonly players: PlayerCount;
  readonly situation: Situation;
  /** Players still to act after the player. */
  readonly seatsBehind: number;
  readonly stack?: StackDepth;
  /** How often the raiser raises, as the player set it on the raiser's seat; read only for a raise. */
  readonly raises?: RaisesLevel;
}

/** The factors a pre-flop answer can list, by id, with the type of each one's values. */
export interface PreflopFactors {
  readonly size: RaiseSize;
  readonly stack: StackDepth;
  readonly raises: RaisesLevel;
  readonly callers: number;
  readonly behind: number;
}
export type PreflopFactorId = FactorId<PreflopFactors>;
/** Pre-flop answers have no numbers behind them; their info button explains the rules. */
export type PreflopFactId = never;
export type PreflopDecision = Decision<PreflopInput, PreflopFactors, PreflopFactId>;
type PreflopFactor<Id extends PreflopFactorId> = Factor<PreflopInput, PreflopFactors[Id], Id>;
/** One line of a pre-flop answer: a factor and the values that would change it. */
export type PreflopFactorResult = AnyFactorResult<PreflopInput, PreflopFactors>;

/**
 * A check of each line of the answer to `input`: whether a tap on it can set its factor. From the
 * one tap: all but the players behind, which come from the table. From the seat walk: only what
 * the walk doesn't say, the stacks and the raiser's habit. Either way the raiser's habit is set on
 * the raiser's seat, so only once that seat is known.
 */
export function canSetFactor(
  input: PreflopInput,
  from: 'tap' | 'walk',
): (result: PreflopFactorResult) => boolean {
  return (result) => {
    if (isRaiserTrait(result)) return raiserIn(input.situation) !== undefined;
    const { id } = result.factor;
    return from === 'tap' ? id !== 'behind' : id === 'stack';
  };
}

/** Whether a factor is a trait of the raiser's seat, saved on that seat rather than the page. */
export function isRaiserTrait({ factor }: PreflopFactorResult): boolean {
  return factor.id === RAISES.id;
}

/** The answer: what to do, and each input that changes it. */
export function decidePreflop(input: PreflopInput): PreflopDecision {
  return decisionOf(verdictOf, input, factorsFor(input), {});
}

/** Whether the player has a choice to make in this situation; the big blind has none unopened. */
export function hasDecision(situation: Situation, players: PlayerCount): boolean {
  return rulesFor(situation.kind, seatOf(situation.heroIn, players)) !== undefined;
}

/**
 * The pure verdict: the first rule that holds gives the action; with none, fold, or check when
 * calling costs nothing.
 */
export function verdictOf(input: PreflopInput): Verdict {
  const read = readOf(input);
  const rule = rulesOf(input).find((r) => holds(r, input, read));
  const free = owesNothing(input.situation);
  if (!rule) return { action: free ? 'check' : 'fold' };
  if (rule.action === 'call') return { action: free ? 'check' : 'call' };
  const { callers } = read;
  return {
    action: 'raise',
    size: isRaised(input.situation) ? reraiseTo(callers) : openTo(callers),
  };
}

function rulesOf(input: PreflopInput): readonly Rule[] {
  const { kind, heroIn } = input.situation;
  const rules = rulesFor(kind, seatOf(heroIn, input.players));
  if (!rules) throw new Error(`The player has no decision to make: ${kind}, ${heroIn}`);
  return rules;
}

/** Heads-up the small blind holds the dealer button, so it plays an open as the button does. */
function seatOf(heroIn: HeroIn, players: PlayerCount): HeroIn {
  return heroIn === 'smallBlind' && players === 2 ? 'nothing' : heroIn;
}

/** What the rules compare, read once per verdict: the hand, and each factor's value. */
interface Read {
  readonly hand: HandStrength;
  readonly callers: number;
  readonly size: RaiseSize;
  readonly stack: StackDepth;
  readonly raises: RaisesLevel;
}

function readOf(input: PreflopInput): Read {
  return {
    hand: handStrength(input.hand),
    callers: valueOf(callersFactor(input), input),
    size: valueOf(SIZE, input),
    stack: valueOf(STACK, input),
    raises: valueOf(RAISES_FACTOR, input),
  };
}

function holds(rule: Rule, input: PreflopInput, read: Read): boolean {
  return (
    rule.hands.some((entry) => covers(entry, read.hand)) &&
    (rule.maxBehind === undefined || input.seatsBehind <= rule.maxBehind) &&
    (rule.minCallers === undefined || read.callers >= rule.minCallers) &&
    (rule.maxSize === undefined ||
      RAISE_SIZES.indexOf(read.size) <= RAISE_SIZES.indexOf(rule.maxSize)) &&
    (!rule.deep || read.stack === 'deep') &&
    (rule.raises === undefined ||
      RAISES_LEVELS.indexOf(read.raises) >= RAISES_LEVELS.indexOf(rule.raises))
  );
}

/** The big blind facing no raise has already paid to see the flop. */
function owesNothing(situation: Situation): boolean {
  return !isRaised(situation) && situation.heroIn === 'bigBlind';
}

/**
 * The factors this situation's rules read, in the order the answer leads with them: what the
 * player may not have entered (the raise, the stacks, the raiser, the callers) before the seat
 * they know. A factor no rule here reads, or with one possible value, is left out.
 */
function factorsFor(input: PreflopInput): AnyFactor<PreflopInput, PreflopFactors>[] {
  const rules = rulesOf(input);
  const reads = (limit: keyof Rule) => rules.some((rule) => rule[limit] !== undefined);
  // The raise size grows with the callers, so any raise reads them too.
  const raisesAny = rules.some((rule) => rule.action === 'raise');
  const factors: (AnyFactor<PreflopInput, PreflopFactors> | false)[] = [
    isRaised(input.situation) && SIZE,
    reads('deep') && STACK,
    reads('raises') && RAISES_FACTOR,
    (reads('minCallers') || raisesAny) && callersFactor(input),
    reads('maxBehind') && behindFactor(input),
  ];
  return factors.filter((factor) => factor !== false).filter((factor) => factor.values.length > 1);
}

/** How big the raise is; one tap on "A raise" doesn't say, so a small one is assumed. */
const SIZE: PreflopFactor<'size'> = {
  id: 'size',
  values: RAISE_SIZES,
  ordered: true,
  fallback: 'small',
  get({ situation }) {
    return isRaised(situation) ? situation.size : undefined;
  },
  set(input, size) {
    const { situation } = input;
    return isRaised(situation) ? { ...input, situation: { ...situation, size } } : input;
  },
};

const STACK: PreflopFactor<'stack'> = {
  id: 'stack',
  values: STACK_DEPTHS,
  ordered: true,
  fallback: DEFAULT_STACK,
  get(input) {
    return input.stack;
  },
  set(input, stack) {
    return { ...input, stack };
  },
};

/** How often the raiser raises: their seat's trait. */
const RAISES_FACTOR: PreflopFactor<'raises'> = traitFactor(
  RAISES,
  (input) => input.raises,
  (input, raises) => ({ ...input, raises }),
);

/**
 * Players who called before the player: the limpers, or those who called the raise. One tap on
 * "Callers" assumes one; one tap on "A raise" assumes nobody called it.
 */
function callersFactor(input: PreflopInput): PreflopFactor<'callers'> {
  const values = possibleCallers(input.situation, input.players, input.seatsBehind);
  return {
    id: 'callers',
    values,
    ordered: true,
    fallback: values[0]!,
    get({ situation }) {
      return callersIn(situation);
    },
    set(input, callers) {
      return { ...input, situation: withCallers(input.situation, callers) };
    },
  };
}

/**
 * How many players can have called: at least one for "Callers". On the first round that is at
 * most every seat that acts before the player; once the player has called or raised, the seats
 * behind them have had their turn too. The raiser is never one of them.
 */
export function possibleCallers(
  { kind, heroIn }: Pick<Situation, 'kind' | 'heroIn'>,
  players: PlayerCount,
  seatsBehind: number,
): readonly number[] {
  const hasActed = heroIn === 'called' || heroIn === 'raised';
  const before = players - 1 - (hasActed ? 0 : seatsBehind);
  switch (kind) {
    case 'unopened':
      return [0];
    case 'callers':
      return range(1, Math.max(1, before));
    case 'raise':
    case 'reraise':
      return range(0, Math.max(0, before - 1));
  }
}

/**
 * Players behind, from 2 (the blinds are behind every other seat) to every seat that hasn't
 * already acted: the callers and the raiser sit before you. The rules read it only for seats
 * that are not blinds; for a blind, whose 0 or 1 sits below 2, the values start at its own
 * count so it is one of them.
 */
function behindFactor(input: PreflopInput): PreflopFactor<'behind'> {
  const { situation } = input;
  const acted = valueOf(callersFactor(input), input) + (isRaised(situation) ? 1 : 0);
  // Never below the table's own count, so the value the answer used is always one of them.
  const most = Math.max(input.seatsBehind, input.players - 1 - acted);
  return {
    id: 'behind',
    values: range(Math.min(2, input.seatsBehind), most),
    ordered: true,
    fallback: input.seatsBehind,
    get({ seatsBehind }) {
      return seatsBehind;
    },
    set(input, seatsBehind) {
      return { ...input, seatsBehind };
    },
  };
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
