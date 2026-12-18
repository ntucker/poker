/**
 * The after-flop game with more than one opponent (part 3 of `docs/plans/opponent-model.md`,
 * "More than one opponent"): the same policies as heads-up, every seat still in acting in seat
 * order, and the pot going to the best hand among those left at the river.
 *
 * Heads-up, `game.ts` works out every action both policies can take. With up to nine seats that
 * tree is far too big, so this game samples each seat's action. A deal fixes every random number
 * a seat acts on (`decisionNumber`), so two games played on one deal differ only where their
 * policies differ, and a training sweep that changes one key sees no new dealing noise.
 */
import type { BetSizes } from './game';
import {
  actionChance,
  BET,
  CALL,
  CHECK,
  FACING_BET,
  FACING_CHECK,
  FACING_RAISE,
  FIRST,
  FOLD,
  RAISE,
  type SeatPolicy,
  type Spot,
} from './policy';
import { RIVER, STREETS, strengthOf } from './strength';

/**
 * One deal of a multiway game, seats in acting order: each seat's strength on the flop and turn,
 * its class on the river, and its river score.
 */
export interface MultiwayDeal {
  /** Seat s's strength on street t is `strengths[s * 3 + t]`; on the river, its class. */
  readonly strengths: Uint8Array;
  /** Each seat's river score: the higher wins the showdown. */
  readonly scores: Int32Array;
  /** Names the random numbers every seat acts on in this deal. */
  readonly seed: number;
}

/** Who plays: every seat's policy in acting order, which seat is the player, and the stacks. */
export interface MultiwayGame {
  readonly seats: readonly SeatPolicy[];
  readonly player: number;
  /** Chips behind every seat at the flop, in flop pots. */
  readonly depth: number;
  readonly sizes: BetSizes;
}

/** A choice the player made: the street, strength and spot it saw, and the action. */
export interface Decision {
  readonly street: number;
  readonly strength: number;
  readonly situation: number;
  /** Facing a bet: whether raising was open. */
  readonly canRaise: boolean;
  readonly action: number;
}

/** The most times one seat acts on one street: before a bet, facing it, facing a raise. */
const ACTS_PER_STREET = 3;

/**
 * The random number a seat acts on: one per deal, street, seat and act, the same in every game
 * played on the deal.
 */
export function decisionNumber(seed: number, street: number, seat: number, act: number): number {
  let h = seed ^ Math.imul(((street * 16 + seat) * ACTS_PER_STREET + act) | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Where a forced choice applies: the player's `at`-th decision of the deal takes `action`. */
export interface Forced {
  readonly at: number;
  readonly action: number;
}

const CHECK_OR_BET = [CHECK, BET] as const;
const FOLD_CALL_OR_RAISE = [FOLD, CALL, RAISE] as const;
const FOLD_OR_CALL = [FOLD, CALL] as const;

/**
 * Plays `deal` in `game` and returns the player's net chips from the flop on, in flop pots. Every
 * decision the player makes is passed to `decided` in order; `forced` overrides one of them.
 */
export function playDeal(
  game: MultiwayGame,
  deal: MultiwayDeal,
  forced?: Forced,
  decided?: (decision: Decision) => void,
): number {
  return new Hand(game, deal, forced, decided).play();
}

/** One deal being played: the chips and choices so far. */
class Hand {
  readonly #folded: Uint8Array;
  /** What each seat has put in on this street, and what it would have at the full sizes. */
  readonly #put: Float64Array;
  readonly #full: Float64Array;
  /** How many times each seat has acted on this street. */
  readonly #acts: Uint8Array;
  readonly #spot: { situation: number; price: number; canRaise: boolean } = {
    situation: FIRST,
    price: 1,
    canRaise: false,
  };
  #left: number;
  #pot = 1;
  #stack: number;
  #paid = 0;
  #decisions = 0;
  #street = 0;

  constructor(
    readonly game: MultiwayGame,
    readonly deal: MultiwayDeal,
    readonly forced: Forced | undefined,
    readonly decided: ((decision: Decision) => void) | undefined,
  ) {
    const n = game.seats.length;
    this.#folded = new Uint8Array(n);
    this.#put = new Float64Array(n);
    this.#full = new Float64Array(n);
    this.#acts = new Uint8Array(n);
    this.#left = n;
    this.#stack = game.depth;
  }

  play(): number {
    const { player } = this.game;
    for (let street = 0; street < STREETS.length; street++) {
      if (this.#left === 1 || this.#folded[player] || this.#stack <= 0) break;
      this.#street = street;
      this.#playStreet();
    }
    return this.#showdown();
  }

  #playStreet() {
    const n = this.game.seats.length;
    const { sizes } = this.game;
    const put = this.#put;
    const full = this.#full;
    put.fill(0);
    full.fill(0);
    this.#acts.fill(0);

    // Checks until someone bets.
    let bettor = -1;
    let acted = false;
    for (let seat = 0; seat < n && bettor < 0; seat++) {
      if (this.#folded[seat]) continue;
      const spot = this.#at(acted ? FACING_CHECK : FIRST, 1, false);
      acted = true;
      if (this.#choose(seat, spot, CHECK_OR_BET) === BET) bettor = seat;
    }
    if (bettor < 0) return;

    const fullBet = sizes.bet * this.#pot;
    const fullRaise = sizes.raiseTimes * fullBet;
    const bet = Math.min(fullBet, this.#stack);
    const raise = Math.min(sizes.raiseTimes * bet, this.#stack);
    const capped = bet < fullBet || raise < fullRaise;
    const canRaise = raise > bet;
    put[bettor] = bet;
    full[bettor] = fullBet;
    // Every other seat answers the bet in turn, until one raises.
    let raiser = -1;
    for (let k = 1; k < n && raiser < 0; k++) {
      const seat = (bettor + k) % n;
      if (this.#folded[seat]) continue;
      const price = capped ? this.#price(seat, bet, fullBet) : 1;
      const spot = this.#at(FACING_BET, price, canRaise);
      const action = this.#choose(seat, spot, canRaise ? FOLD_CALL_OR_RAISE : FOLD_OR_CALL);
      if (action === FOLD) this.#fold(seat);
      else if (action === CALL) this.#match(seat, bet, fullBet);
      else {
        this.#match(seat, raise, fullRaise);
        raiser = seat;
      }
    }
    // After a raise, every other seat still in answers it: no second raise on a street.
    for (let k = 1; raiser >= 0 && k < n; k++) {
      const seat = (raiser + k) % n;
      if (this.#folded[seat]) continue;
      const price = capped ? this.#price(seat, raise, fullRaise) : 1;
      const spot = this.#at(FACING_RAISE, price, false);
      if (this.#choose(seat, spot, FOLD_OR_CALL) === FOLD) this.#fold(seat);
      else this.#match(seat, raise, fullRaise);
    }
    this.#paid += put[this.game.player]!;
    this.#pot += sum(put);
    this.#stack -= raiser >= 0 ? raise : bet;
  }

  /** The spot to act at, reusing one object: an action reads it before the next is made. */
  #at(situation: number, price: number, canRaise: boolean): Spot {
    const spot = this.#spot;
    spot.situation = situation;
    spot.price = price;
    spot.canRaise = canRaise;
    return spot;
  }

  /** Facing a bet of `to` (`toFull` at the full sizes): its price as a share of the full one. */
  #price(seat: number, to: number, toFull: number): number {
    const call = to - this.#put[seat]!;
    const callFull = toFull - this.#full[seat]!;
    const actual = call / (this.#pot + sum(this.#put) + call);
    const atFull = callFull / (this.#pot + sum(this.#full) + callFull);
    return Math.min(1, actual / atFull);
  }

  /** The action `seat` takes at `spot` among `options`, from its policy and the deal's number. */
  #choose(seat: number, spot: Spot, options: readonly number[]): number {
    const { game, deal } = this;
    const street = this.#street;
    const u = decisionNumber(deal.seed, street, seat, this.#acts[seat]!++);
    const index = deal.strengths[seat * 3 + street]!;
    const strength = street === RIVER ? strengthOf(index, false) : index;
    let action = options[options.length - 1]!;
    let total = 0;
    for (const option of options) {
      total += actionChance(game.seats[seat]!, street, strength, spot, option);
      if (u < total) {
        action = option;
        break;
      }
    }
    if (seat !== game.player) return action;
    if (this.forced?.at === this.#decisions) action = this.forced.action;
    this.#decisions++;
    this.decided?.({
      street,
      strength,
      situation: spot.situation,
      canRaise: spot.canRaise,
      action,
    });
    return action;
  }

  #match(seat: number, to: number, toFull: number) {
    this.#put[seat] = to;
    this.#full[seat] = toFull;
  }

  #fold(seat: number) {
    this.#folded[seat] = 1;
    this.#left--;
  }

  /** The player's net chips once the betting is over. */
  #showdown(): number {
    const { player } = this.game;
    const { scores } = this.deal;
    if (this.#folded[player]) return -this.#paid;
    if (this.#left === 1) return this.#pot - this.#paid;
    const sharing = winnersSharing(scores, player, this.#folded);
    return sharing === 0 ? -this.#paid : this.#pot / sharing - this.#paid;
  }
}

/**
 * How many seats split the pot at a showdown that `player` wins or ties, or 0 when it loses:
 * the best score among the seats not `folded` (every seat, without it), and how many hold it.
 */
export function winnersSharing(scores: Int32Array, player: number, folded?: Uint8Array): number {
  let best = -Infinity;
  let sharing = 0;
  for (let seat = 0; seat < scores.length; seat++) {
    if (folded?.[seat]) continue;
    if (scores[seat]! > best) [best, sharing] = [scores[seat]!, 1];
    else if (scores[seat] === best) sharing++;
  }
  return scores[player]! < best ? 0 : sharing;
}

function sum(values: Float64Array): number {
  let total = 0;
  for (let i = 0; i < values.length; i++) total += values[i]!;
  return total;
}
