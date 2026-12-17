import {
  decisionOf,
  valueOf,
  type Decision,
  type Factor,
  type Verdict,
} from '../decision/decision';
import type { Hand } from '../hands/cards';
import type { PlayerCount } from '../players/players';
import { callersIn, isRaised, type HeroIn, type Situation } from '../table/situation';
import { RAISE_SIZES, type RaiseSize } from '../table/size';
import {
  DEFAULT_RAISES,
  DEFAULT_STACK,
  openTo,
  RAISES_LEVELS,
  reraiseTo,
  STACK_DEPTHS,
  type RaisesLevel,
  type StackDepth,
} from './policy';
import { covers, rulesFor, type Rule } from './rules';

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
  /** How often the raiser raises; only read when there is a raise. */
  readonly raises?: RaisesLevel;
}

/** The answer: what to do, and each input that changes it. */
export function decidePreflop(input: PreflopInput): Decision<PreflopInput> {
  return decisionOf(verdictOf, input, factorsFor(input));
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
  const rule = rulesOf(input).find((r) => holds(r, input));
  const free = owesNothing(input.situation);
  if (!rule) return { action: free ? 'check' : 'fold' };
  if (rule.action === 'call') return { action: free ? 'check' : 'call' };
  const callers = valueOf(callersFactor(input), input);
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

function holds(rule: Rule, input: PreflopInput): boolean {
  return (
    rule.hands.some((entry) => covers(entry, input.hand)) &&
    (rule.maxBehind === undefined || input.seatsBehind <= rule.maxBehind) &&
    (rule.minCallers === undefined || valueOf(callersFactor(input), input) >= rule.minCallers) &&
    (rule.maxSize === undefined ||
      RAISE_SIZES.indexOf(valueOf(SIZE, input)) <= RAISE_SIZES.indexOf(rule.maxSize)) &&
    (!rule.deep || valueOf(STACK, input) === 'deep') &&
    (rule.raises === undefined ||
      RAISES_LEVELS.indexOf(valueOf(RAISES, input)) >= RAISES_LEVELS.indexOf(rule.raises))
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
function factorsFor(input: PreflopInput): Factor<PreflopInput, unknown>[] {
  const rules = rulesOf(input);
  const reads = (limit: keyof Rule) => rules.some((rule) => rule[limit] !== undefined);
  // The raise size grows with the callers, so any raise reads them too.
  const raisesAny = rules.some((rule) => rule.action === 'raise');
  const factors = [
    isRaised(input.situation) && SIZE,
    reads('deep') && STACK,
    reads('raises') && RAISES,
    (reads('minCallers') || raisesAny) && callersFactor(input),
    reads('maxBehind') && behindFactor(input),
  ] as const;
  return factors.filter((factor) => factor !== false && factor.values.length > 1) as Factor<
    PreflopInput,
    unknown
  >[];
}

/** How big the raise is; one tap on "A raise" doesn't say, so a small one is assumed. */
const SIZE: Factor<PreflopInput, RaiseSize> = {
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

const STACK: Factor<PreflopInput, StackDepth> = {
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

const RAISES: Factor<PreflopInput, RaisesLevel> = {
  id: 'raises',
  values: RAISES_LEVELS,
  ordered: true,
  fallback: DEFAULT_RAISES,
  get(input) {
    return input.raises;
  },
  set(input, raises) {
    return { ...input, raises };
  },
};

/**
 * Players who called before the player: the limpers, or those who called the raise. One tap on
 * "Callers" assumes one; one tap on "A raise" assumes nobody called it.
 */
function callersFactor(input: PreflopInput): Factor<PreflopInput, number> {
  const { kind } = input.situation;
  const least = kind === 'callers' ? 1 : 0;
  // Every seat that acts before the player, less the raiser.
  const before =
    kind === 'unopened' ? 0 : input.players - 1 - input.seatsBehind - (kind === 'callers' ? 0 : 1);
  // A count entered from a link joins the values as it is, so the answer uses it.
  const most = Math.max(least, before, callersIn(input.situation) ?? 0);
  return {
    id: 'callers',
    values: range(least, most),
    ordered: true,
    fallback: least,
    get({ situation }) {
      return callersIn(situation);
    },
    set(input, callers) {
      const { situation } = input;
      if (situation.kind === 'callers') {
        return { ...input, situation: { ...situation, count: callers } };
      }
      return isRaised(situation) ? { ...input, situation: { ...situation, callers } } : input;
    },
  };
}

/** Players behind: the seats the player could sit in at this table that are not blinds. */
function behindFactor(input: PreflopInput): Factor<PreflopInput, number> {
  return {
    id: 'behind',
    values: range(Math.min(2, input.seatsBehind), input.players - 1),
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
