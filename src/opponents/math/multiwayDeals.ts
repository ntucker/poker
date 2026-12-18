/**
 * Deals for the multiway game (`multiway.ts`): the player's holding, each opponent's from its
 * own range, and a turn and river, on one flop.
 */
import { TOTAL_DEALS } from '../../hands/cards';
import { HOLDINGS } from '../../hands/holdings';
import type { PerHolding } from '../range';
import type { MultiwayDeal } from './multiway';
import type { FlopStrengths } from './strength';

/** Draws a holding with chance proportional to its weight. */
export type HoldingDraw = (random: () => number) => number;

/** A draw from `weights` (one per holding, not all zero). */
export function holdingDraw(weights: PerHolding): HoldingDraw {
  const cumulative = new Float64Array(TOTAL_DEALS);
  let total = 0;
  weights.forEach((w, holding) => (cumulative[holding] = total += w));
  if (!(total > 0)) throw new RangeError('a range to draw from needs some weight');
  return (random) => {
    const target = random() * total;
    let low = 0;
    let high = TOTAL_DEALS - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (cumulative[middle]! <= target) low = middle + 1;
      else high = middle;
    }
    return low;
  };
}

/** The cards of one deal: the player's holding, then each opponent's, and the turn and river. */
export interface Dealt {
  readonly holdings: Int32Array;
  readonly turn: number;
  readonly river: number;
  /** Names the random numbers every seat acts on (`decisionNumber`). */
  readonly seed: number;
}

/** Tries per opponent before a deal gives up: a range can be too narrow for every seat. */
const TRIES = 100;

/**
 * Cards for one deal on `flop`: `mine` (a holding) for the player and one holding drawn from
 * each of `opponents`, then a turn and river from the cards left; undefined when `mine` uses a
 * flop card or an opponent's draws keep hitting cards already dealt. Opponents draw in a random
 * order, each until its holding shares no card with the flop or the holdings before it, so no
 * opponent is favored by drawing first. Drawing seat by seat is close to, not exactly, drawing
 * every seat at once: in a narrow range the seats drawn last take what the others left, though
 * the random order spreads that over the seats.
 */
export function dealCards(
  flop: FlopStrengths,
  mine: number,
  opponents: readonly HoldingDraw[],
  random: () => number,
): Dealt | undefined {
  const holdings = new Int32Array(opponents.length + 1);
  const used = new Uint8Array(52);
  for (const card of flop.cards) used[card] = 1;
  const take = (holding: number) => {
    const [a, b] = HOLDINGS[holding]!;
    if (used[a] || used[b]) return false;
    used[a] = used[b] = 1;
    return true;
  };
  if (!take(mine)) return undefined;
  holdings[0] = mine;
  for (const o of shuffled(opponents.length, random)) {
    let tries = 0;
    let holding: number;
    do {
      if (tries++ === TRIES) return undefined;
      holding = opponents[o]!(random);
    } while (!take(holding));
    holdings[o + 1] = holding;
  }
  let turn: number;
  do turn = Math.floor(random() * 52);
  while (used[turn]);
  let river: number;
  do river = Math.floor(random() * 52);
  while (used[river] || river === turn);
  return { holdings, turn, river, seed: Math.floor(random() * 4294967296) };
}

/** 0 to n − 1 in a random order. */
function shuffled(n: number, random: () => number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/**
 * `dealt` seated for the game: the player in seat `player` of the acting order, the opponents in
 * the other seats in their order.
 */
export function seatDeal(flop: FlopStrengths, dealt: Dealt, player: number): MultiwayDeal {
  const { holdings, turn, river } = dealt;
  const seats = holdings.length;
  const strengths = new Uint8Array(seats * 3);
  const scores = new Int32Array(seats);
  for (let seat = 0; seat < seats; seat++) {
    const holding = holdings[seat === player ? 0 : seat < player ? seat + 1 : seat]!;
    strengths[seat * 3] = flop.flop[holding]!;
    strengths[seat * 3 + 1] = flop.turn[turn * TOTAL_DEALS + holding]!;
    strengths[seat * 3 + 2] = flop.riverClass(holding, turn, river);
    scores[seat] = flop.riverScoreOf(holding, turn, river);
  }
  return { strengths, scores, seed: dealt.seed };
}

/** The player's share of the pot when every seat of `deal` sees the showdown: the all-in value. */
export function showdownShare(deal: MultiwayDeal, player: number): number {
  const { scores } = deal;
  let best = -Infinity;
  let sharing = 0;
  for (const score of scores) {
    if (score > best) [best, sharing] = [score, 1];
    else if (score === best) sharing++;
  }
  return scores[player] === best ? 1 / sharing : 0;
}
