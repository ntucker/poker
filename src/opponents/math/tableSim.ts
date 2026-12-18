/**
 * A table of players who all play one profile, dealt many times, counting what tracking software
 * counts (part 1, "Where the defaults come from"): VPIP, the share of hands a player put chips in
 * voluntarily, calls of a raise included; and PFR, the share they raised, re-raises included.
 * `scripts/calibrate.ts` sets `plays` and `raises` so these come out at the published totals.
 *
 * Each seat acts in order with the chances of `profile.ts`. Facing an open it continues with the
 * chance of part 2, priced in the pot of that moment (earlier callers included), and the first
 * seat to re-raise does so to 3 times the open. Everyone still in then calls or folds the
 * re-raise; nobody raises a third time. Stacks are `PRESENTED_STACK`.
 */
import { HAND_OF_HOLDING, holdingIndex } from '../../hands/holdings';
import { seededRandom } from '../../hands/math/simulate';
import {
  callValue,
  PRESENTED_STACK,
  type AnsweringSeatName,
  type CallsTable,
  type OpenSize,
  type Presented,
} from '../calls';
import {
  ALL_HANDS,
  answerChances,
  continueChances,
  MOST_BEHIND,
  openChances,
  type Chances,
  type PerHand,
  type Profile,
} from '../profile';
import type { Position } from './afterFlop';

/** The re-raise is to this many times the open (part 1's table, `reraises`). */
export const RERAISE_TIMES = 3;

/** What a run of the table counted. Shares are of seat-hands dealt unless named otherwise. */
export interface TableCounts {
  readonly hands: number;
  readonly vpip: number;
  readonly pfr: number;
  /** Hands with an open (a first raise). */
  readonly opens: number;
  /** Calls of an open before anyone re-raised it, per open. */
  readonly callersPerOpen: number;
  /** Of seats that had not acted and faced an open: the share that continued, and that re-raised. */
  readonly freshContinues: number;
  readonly freshReraises: number;
  /** Of openers facing a re-raise: the share that called. */
  readonly openerCallsReraise: number;
}

interface Seat {
  hand: number;
  inPot: number;
  state: 'waiting' | 'limped' | 'checked' | 'raised' | 'called' | 'folded';
  voluntary: boolean;
  raised: boolean;
}

/**
 * Deals `tables` hands at a table of `players` (2 to 9) who all play `profile`, with `calls` the
 * calls table of `profile`'s own presented ranges, and counts them. The same `seed` deals the
 * same cards and draws the same chances, so two profiles compare without dealing noise.
 */
export function runTable(
  profile: Profile,
  calls: CallsTable,
  { players, tables, seed }: { players: number; tables: number; seed: number },
): TableCounts {
  const random = seededRandom(seed, `table/${players}`);
  const chances = new ChanceCache(profile, calls);
  const counts = {
    vpip: 0,
    pfr: 0,
    opens: 0,
    callsOfOpen: 0,
    freshFaced: 0,
    freshContinued: 0,
    freshReraised: 0,
    openerFaced: 0,
    openerCalled: 0,
  };
  const deck = Array.from({ length: 52 }, (_, c) => c);
  const smallBlind = players - 2;
  const bigBlind = players - 1;
  // After the flop the blinds act first, then everyone else in pre-flop order.
  const flopRank = (seat: number) => (seat >= smallBlind ? seat - smallBlind : seat + 2);
  const positionOf = (seat: number, against: number): Position =>
    flopRank(seat) > flopRank(against) ? 'inPosition' : 'outOfPosition';

  for (let t = 0; t < tables; t++) {
    for (let i = 0; i < 2 * players; i++) {
      const j = i + Math.floor(random() * (52 - i));
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    const seats: Seat[] = Array.from({ length: players }, (_, s) => ({
      hand: HAND_OF_HOLDING[holdingIndex(deck[2 * s]!, deck[2 * s + 1]!)]!,
      inPot: s === smallBlind ? 0.5 : s === bigBlind ? 1 : 0,
      state: 'waiting',
      voluntary: false,
      raised: false,
    }));
    const pot = () => seats.reduce((sum, s) => sum + s.inPot, 0);

    // Nobody raised yet: each seat opens, limps or folds.
    let opener = -1;
    for (let s = 0; s < players && opener < 0; s++) {
      const seat = seats[s]!;
      const { raise, call } = chances.open(players - 1 - s);
      const u = random();
      if (u < raise[seat.hand]!) {
        opener = s;
        Object.assign(seat, {
          inPot: profile.opensTo,
          state: 'raised',
          voluntary: true,
          raised: true,
        });
      } else if (u < raise[seat.hand]! + call[seat.hand]!) {
        // The big blind's free check is not a voluntary play.
        if (s === bigBlind) seat.state = 'checked';
        else Object.assign(seat, { inPot: 1, state: 'limped', voluntary: true });
      } else {
        seat.state = s === bigBlind ? 'checked' : 'folded';
      }
    }
    if (opener < 0) {
      countSeats(seats, counts);
      continue;
    }
    counts.opens++;
    const openerBehind = players - 1 - opener;

    // The open is answered by the seats after it, then by the limpers before it.
    const answering = [
      ...seats.map((_, s) => s).filter((s) => s > opener),
      ...seats.map((_, s) => s).filter((s) => s < opener && seats[s]!.state === 'limped'),
    ];
    let reraiser = -1;
    let reraise: Presented | undefined;
    for (const s of answering) {
      const seat = seats[s]!;
      const position = positionOf(s, opener);
      if (reraiser >= 0) {
        const calls = chances.reraiseCalls(reraise!, seat, pot(), profile.opensTo, position);
        callOrFold(seat, calls, RERAISE_TIMES * profile.opensTo, random);
        continue;
      }
      const fresh = seat.state === 'waiting';
      const answer = chances.openAnswer(openerBehind, fresh, seat.inPot, pot(), position);
      const u = random();
      if (fresh) counts.freshFaced++;
      if (u < answer.raise[seat.hand]!) {
        reraiser = s;
        reraise = {
          action: 'reraise',
          seat: seatName(fresh, s, opener, position, players),
          facing: profile.opensTo as OpenSize,
        };
        Object.assign(seat, {
          inPot: RERAISE_TIMES * profile.opensTo,
          state: 'raised',
          voluntary: true,
          raised: true,
        });
        if (fresh) counts.freshReraised++;
      } else if (u < answer.raise[seat.hand]! + answer.call[seat.hand]!) {
        Object.assign(seat, { inPot: profile.opensTo, state: 'called', voluntary: true });
        counts.callsOfOpen++;
      } else {
        seat.state = 'folded';
      }
      if (fresh && u < answer.raise[seat.hand]! + answer.call[seat.hand]!) counts.freshContinued++;
    }

    // Everyone still in who put in less than the re-raise calls or folds it, in acting order.
    if (reraiser >= 0) {
      for (let s = 0; s < players; s++) {
        const seat = seats[s]!;
        if (
          s === reraiser ||
          seat.state === 'folded' ||
          seat.inPot === RERAISE_TIMES * profile.opensTo
        ) {
          continue;
        }
        const calls = chances.reraiseCalls(
          reraise!,
          seat,
          pot(),
          profile.opensTo,
          positionOf(s, reraiser),
        );
        const called = callOrFold(seat, calls, RERAISE_TIMES * profile.opensTo, random);
        if (s === opener) {
          counts.openerFaced++;
          if (called) counts.openerCalled++;
        }
      }
    }
    countSeats(seats, counts);
  }
  const hands = tables * players;
  return {
    hands,
    vpip: counts.vpip / hands,
    pfr: counts.pfr / hands,
    opens: counts.opens,
    callersPerOpen: counts.callsOfOpen / counts.opens,
    freshContinues: counts.freshContinued / counts.freshFaced,
    freshReraises: counts.freshReraised / counts.freshFaced,
    openerCallsReraise: counts.openerCalled / counts.openerFaced,
  };
}

function countSeats(seats: readonly Seat[], counts: { vpip: number; pfr: number }) {
  for (const seat of seats) {
    if (seat.voluntary) counts.vpip++;
    if (seat.raised) counts.pfr++;
  }
}

/** The seat calls a raise to `size` with its hand's chance in `calls`, or folds. */
function callOrFold(seat: Seat, calls: PerHand, size: number, random: () => number): boolean {
  const called = random() < calls[seat.hand]!;
  if (called) Object.assign(seat, { inPot: size, state: 'called', voluntary: true });
  else seat.state = 'folded';
  return called;
}

/** Which kind of answering seat (`ANSWERING_SEATS`) a re-raiser was. */
function seatName(
  fresh: boolean,
  seat: number,
  opener: number,
  position: Position,
  players: number,
): AnsweringSeatName {
  if (!fresh) return position === 'inPosition' ? 'limperAgainstBigBlind' : 'limper';
  if (seat === players - 2) return 'smallBlind';
  if (seat === players - 1)
    return opener === players - 2 ? 'bigBlindAgainstSmallBlind' : 'bigBlind';
  return 'late';
}

/**
 * The chances each situation gives every hand, worked out once per situation: a table of hands
 * meets the same few pots and positions again and again.
 */
class ChanceCache {
  readonly #profile: Profile;
  readonly #calls: CallsTable;
  readonly #cache = new Map<string, Chances | PerHand>();

  constructor(profile: Profile, calls: CallsTable) {
    this.#profile = profile;
    this.#calls = calls;
  }

  #get<T extends Chances | PerHand>(key: string, make: () => T): T {
    let found = this.#cache.get(key) as T | undefined;
    if (!found) this.#cache.set(key, (found = make()));
    return found;
  }

  open(behind: number): Chances {
    return this.#get(`open/${behind}`, () => openChances(this.#profile, behind));
  }

  /** How a seat answers an open from a seat `raiserBehind`, in a pot of `pot` before it acts. */
  openAnswer(raiserBehind: number, fresh: boolean, inPot: number, pot: number, position: Position) {
    const key = `answer/${raiserBehind}/${fresh}/${inPot}/${pot}/${position}`;
    return this.#get(key, () => {
      const profile = this.#profile;
      const size = profile.opensTo;
      const open: Presented = { action: 'open', behind: raiserBehind };
      const spot = { pot, owed: size - inPot, behind: PRESENTED_STACK - size, position };
      const continues = continueChances(profile, (h) =>
        callValue(this.#calls, open, h, profile.afterFlop, spot),
      );
      const range = fresh ? ALL_HANDS : this.open(MOST_BEHIND).call;
      return answerChances(profile, continues, range);
    });
  }

  /** The chance each hand calls the re-raise `reraise`, having put in `inPot`, in a pot of `pot`. */
  reraiseCalls(reraise: Presented, seat: Seat, pot: number, open: number, position: Position) {
    const key = `reraise/${JSON.stringify(reraise)}/${seat.inPot}/${pot}/${position}`;
    return this.#get(key, () => {
      const profile = this.#profile;
      const size = RERAISE_TIMES * open;
      const spot = { pot, owed: size - seat.inPot, behind: PRESENTED_STACK - size, position };
      return continueChances(profile, (h) =>
        callValue(this.#calls, reraise, h, profile.afterFlop, spot),
      );
    });
  }
}
