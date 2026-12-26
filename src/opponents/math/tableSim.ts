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
import { HANDS } from '../../hands/cards';
import { HAND_OF_HOLDING, holdingIndex } from '../../hands/holdings';
import { seededRandom, shuffleFront } from '../../hands/math/simulate';
import {
  answerTo,
  answeringSeatOf,
  continuesAgainst,
  limpedRange,
  OPEN_SIZES,
  positionAgainst,
  spotAt,
  type CallsTable,
  type OpenSize,
  type Presented,
} from '../calls';
import {
  ALL_HANDS,
  openChances,
  RERAISE_TIMES,
  type Chances,
  type PerHand,
  type Profile,
} from '../profile';
import type { Position } from './afterFlop';

/**
 * What a run of the table counted. Shares are of seat-hands dealt unless named otherwise; a share
 * of something that never happened (no open, no re-raise) is NaN.
 */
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
  /** Seats that had not acted and called the open (not re-raised it), counted by hand (as `HANDS`). */
  readonly freshCallingOpen: Float64Array;
  /** Seats other than the opener that called a re-raise, counted by hand (indexed as `HANDS`). */
  readonly othersCallingReraise: Float64Array;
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
 * same cards and the same draw for each seat's each decision, from separate streams, so two
 * profiles compare without dealing noise however differently their hands play out.
 */
export function runTable(
  profile: Profile,
  calls: CallsTable,
  { players, tables, seed }: { players: number; tables: number; seed: number },
): TableCounts {
  const cards = seededRandom(seed, `cards/${players}`);
  const actions = seededRandom(seed, `actions/${players}`);
  // Each seat's draws: opening, answering the open, answering a re-raise.
  const draws = new Float64Array(3 * players);
  const draw = (seat: number, decision: 0 | 1 | 2) => draws[3 * seat + decision]!;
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
  const freshCallingOpen = new Float64Array(HANDS.length);
  const othersCallingReraise = new Float64Array(HANDS.length);
  const deck = Array.from({ length: 52 }, (_, c) => c);
  const smallBlind = players - 2;
  const bigBlind = players - 1;
  const openTo = profile.opensTo as OpenSize;
  if (!OPEN_SIZES.includes(openTo)) throw new Error(`opensTo ${openTo} is not an open size`);
  const reraiseTo = RERAISE_TIMES * openTo;

  for (let t = 0; t < tables; t++) {
    shuffleFront(deck, 2 * players, 52, cards);
    for (let d = 0; d < draws.length; d++) draws[d] = actions();
    const seats: Seat[] = Array.from({ length: players }, (_, s) => ({
      hand: HAND_OF_HOLDING[holdingIndex(deck[2 * s]!, deck[2 * s + 1]!)]!,
      inPot: s === smallBlind ? 0.5 : s === bigBlind ? 1 : 0,
      state: 'waiting',
      voluntary: false,
      raised: false,
    }));
    let pot = seats.reduce((sum, seat) => sum + seat.inPot, 0);
    const putIn = (seat: Seat, total: number) => {
      pot += total - seat.inPot;
      seat.inPot = total;
    };
    const callTo = (seat: Seat, total: number) => {
      putIn(seat, total);
      Object.assign(seat, { state: 'called', voluntary: true });
    };

    // Nobody raised yet: each seat opens, limps or folds.
    let opener = -1;
    for (let s = 0; s < players && opener < 0; s++) {
      const seat = seats[s]!;
      // Everyone else folded: the big blind takes the blinds without acting.
      if (s === bigBlind && seats.every((other, o) => o === s || other.state === 'folded')) {
        seat.state = 'checked';
        break;
      }
      const { raise, call } = chances.open(players - 1 - s);
      const u = draw(s, 0);
      if (u < raise[seat.hand]!) {
        opener = s;
        putIn(seat, openTo);
        Object.assign(seat, { state: 'raised', voluntary: true, raised: true });
      } else if (u < raise[seat.hand]! + call[seat.hand]!) {
        // The big blind's free check is not a voluntary play.
        if (s === bigBlind) seat.state = 'checked';
        else {
          putIn(seat, 1);
          Object.assign(seat, { state: 'limped', voluntary: true });
        }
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
    let reraiser = -1;
    let reraise: { presented: Presented; key: string } | undefined;
    for (let k = 1; k < players; k++) {
      const s = (opener + k) % players;
      const seat = seats[s]!;
      if (s < opener && seat.state !== 'limped') continue;
      if (reraise) {
        const position = positionAgainst(s, reraiser, players);
        const calls = chances.reraiseCalls(reraise, seat.inPot, pot, position);
        if (draw(s, 2) < calls[seat.hand]!) callTo(seat, reraiseTo);
        else seat.state = 'folded';
        continue;
      }
      const position = positionAgainst(s, opener, players);
      const fresh = seat.state === 'waiting';
      const answer = chances.openAnswer(
        openerBehind,
        fresh ? undefined : players - 1 - s,
        seat.inPot,
        pot,
        position,
      );
      const u = draw(s, 1);
      if (fresh) counts.freshFaced++;
      if (u < answer.raise[seat.hand]!) {
        reraiser = s;
        const presented: Presented = {
          action: 'reraise',
          seat: answeringSeatOf(s, opener, players, fresh, position),
          facing: openTo,
        };
        reraise = { presented, key: JSON.stringify(presented) };
        putIn(seat, reraiseTo);
        Object.assign(seat, { state: 'raised', voluntary: true, raised: true });
        if (fresh) {
          counts.freshContinued++;
          counts.freshReraised++;
        }
      } else if (u < answer.raise[seat.hand]! + answer.call[seat.hand]!) {
        callTo(seat, openTo);
        counts.callsOfOpen++;
        if (fresh) {
          counts.freshContinued++;
          freshCallingOpen[seat.hand]! += 1;
        }
      } else {
        seat.state = 'folded';
      }
    }

    // Everyone still in who put in less than the re-raise calls or folds it, in acting order
    // from the re-raiser.
    if (reraise) {
      for (let k = 1; k < players; k++) {
        const s = (reraiser + k) % players;
        const seat = seats[s]!;
        if (seat.state === 'folded' || seat.inPot === reraiseTo) continue;
        const calls = chances.reraiseCalls(
          reraise,
          seat.inPot,
          pot,
          positionAgainst(s, reraiser, players),
        );
        const called = draw(s, 2) < calls[seat.hand]!;
        if (called) callTo(seat, reraiseTo);
        else seat.state = 'folded';
        if (s === opener) {
          counts.openerFaced++;
          if (called) counts.openerCalled++;
        }
      }
      seats.forEach((seat, s) => {
        if (s !== opener && seat.state === 'called') othersCallingReraise[seat.hand]! += 1;
      });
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
    freshCallingOpen,
    othersCallingReraise,
  };
}

function countSeats(seats: readonly Seat[], counts: { vpip: number; pfr: number }) {
  for (const seat of seats) {
    if (seat.voluntary) counts.vpip++;
    if (seat.raised) counts.pfr++;
  }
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

  /**
   * How a seat answers an open from a seat `raiserBehind`, in a pot of `pot` before it acts:
   * a fresh seat (`limpedBehind` undefined) from every hand, a limper from its limps with
   * `limpedBehind` players left when it limped.
   */
  openAnswer(
    raiserBehind: number,
    limpedBehind: number | undefined,
    inPot: number,
    pot: number,
    position: Position,
  ) {
    return this.#get(`answer/${raiserBehind}/${limpedBehind}/${inPot}/${pot}/${position}`, () => {
      const profile = this.#profile;
      const open: Presented = { action: 'open', behind: raiserBehind };
      const spot = spotAt(pot, inPot, profile.opensTo, position);
      const from = limpedBehind === undefined ? ALL_HANDS : limpedRange(profile, limpedBehind);
      // Every seat has the same stack, so a seat can re-raise exactly when chips stay behind.
      return answerTo(profile, this.#calls, open, spot, from, spot.behind > 0);
    });
  }

  /** The chance each hand calls `reraise`, having put in `inPot`, in a pot of `pot`. */
  reraiseCalls(
    reraise: { presented: Presented; key: string },
    inPot: number,
    pot: number,
    position: Position,
  ) {
    return this.#get(`reraise/${reraise.key}/${inPot}/${pot}/${position}`, () => {
      const profile = this.#profile;
      const spot = spotAt(pot, inPot, RERAISE_TIMES * profile.opensTo, position);
      return continuesAgainst(profile, this.#calls, reraise.presented, spot);
    });
  }
}
