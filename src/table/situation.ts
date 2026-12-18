import { currentStreet, nextToAct, restFold, type HandState, type SeatAction } from './hand';
import { blindsOf } from './order';
import type { RaiseSize } from './size';
import { HERO, type Table } from './table';

/** What the player has already put in this round. */
export type HeroIn = 'nothing' | 'smallBlind' | 'bigBlind' | 'called' | 'raised';

/**
 * What the player faces when it is their turn before the flop: the input of the
 * pre-flop rules. `count`, `size` and `callers` are optional because a one-tap
 * entry does not give them.
 */
export type Situation =
  | { kind: 'unopened'; heroIn: HeroIn }
  | { kind: 'callers'; heroIn: HeroIn; count?: number }
  | {
      kind: 'raise' | 'reraise';
      heroIn: HeroIn;
      size?: RaiseSize;
      callers?: number; // players who called this raise
      raiser?: number; // seat, when known
    };

export type RaisedSituation = Exclude<Situation, { kind: 'unopened' | 'callers' }>;

/** Whether someone raised before the player. */
export function isRaised(situation: Situation): situation is RaisedSituation {
  return situation.kind === 'raise' || situation.kind === 'reraise';
}

/**
 * Players who called before the player, when the situation says: the limpers, or those who
 * called the last raise.
 */
export function callersIn(situation: Situation): number | undefined {
  if (situation.kind === 'callers') return situation.count;
  return isRaised(situation) ? situation.callers : undefined;
}

/** The seat of the raise the player faces, when it is known. */
export function raiserIn(situation: Situation): number | undefined {
  return isRaised(situation) ? situation.raiser : undefined;
}

/** The situation with `callers` players calling before the player; unopened stays as it is. */
export function withCallers(situation: Situation, callers: number): Situation {
  if (situation.kind === 'callers') return { ...situation, count: callers };
  return isRaised(situation) ? { ...situation, callers } : situation;
}

/**
 * The situation of the player's next turn before the flop. Before their turn it answers as if
 * every seat still to act before them folds, so it updates as seats are entered. `undefined`
 * when the player has no decision left in that round, and once the flop has begun.
 */
export function situationOf(hand: HandState, table: Table): Situation | undefined {
  const walked = restFold(hand, table);
  if (currentStreet(walked, table) !== 'preflop' || nextToAct(walked, table) !== HERO) {
    return undefined;
  }
  const actions = walked.stages.preflop;
  const heroIn = heroInOf(actions, table);
  const raises = actions.filter((a) => a.kind === 'raise');
  const raise = raises.at(-1);
  if (!raise) {
    const count = othersCalling(actions);
    return count === 0 ? { kind: 'unopened', heroIn } : { kind: 'callers', heroIn, count };
  }
  return {
    kind: raises.length === 1 ? 'raise' : 'reraise',
    heroIn,
    size: raise.size,
    callers: othersCalling(actions.slice(actions.indexOf(raise) + 1)),
    raiser: raise.seat,
  };
}

function othersCalling(actions: readonly SeatAction[]): number {
  return actions.filter((a) => a.kind === 'call' && a.seat !== HERO).length;
}

function heroInOf(actions: readonly SeatAction[], table: Table): HeroIn {
  const own = actions.filter((a) => a.seat === HERO).at(-1);
  if (own?.kind === 'raise') return 'raised';
  if (own?.kind === 'call') return 'called';
  return heroInAtStart(table);
}

/** What the player has put in before anyone acts: a blind, or nothing. */
export function heroInAtStart(table: Table): HeroIn {
  const blinds = blindsOf(table);
  if (blinds.small === HERO) return 'smallBlind';
  if (blinds.big === HERO) return 'bigBlind';
  return 'nothing';
}
