import { type Card, type Rng, fullDeck, rankValue, remainingDeck, shuffle } from './cards';

export function hasFlush(cards: Card[]): boolean {
  const counts: Record<string, number> = {};
  for (const c of cards) counts[c.suit] = (counts[c.suit] ?? 0) + 1;
  return Object.values(counts).some((n) => n >= 5);
}

export function hasStraight(cards: Card[]): boolean {
  const values = new Set(cards.map((c) => rankValue(c.rank)));
  if (values.has(12)) values.add(-1); // the ace also plays low: A-2-3-4-5
  for (let top = 12; top >= 3; top--) {
    let run = true;
    for (let v = top; v > top - 5; v--) {
      if (!values.has(v)) {
        run = false;
        break;
      }
    }
    if (run) return true;
  }
  return false;
}

export type DrawKind = 'flush' | 'straight';

export interface Outs {
  /** Unseen cards that complete a flush or a straight you do not have yet. */
  cards: Card[];
  flush: number;
  straight: number;
}

/** Counts your flush and straight outs. A card that makes both counts once. */
export function countOuts(hole: Card[], board: Card[]): Outs {
  const known = [...hole, ...board];
  const madeFlush = hasFlush(known);
  const madeStraight = hasStraight(known);
  const cards: Card[] = [];
  let flush = 0;
  let straight = 0;
  for (const c of remainingDeck(known)) {
    const next = [...known, c];
    const f = !madeFlush && hasFlush(next);
    const s = !madeStraight && hasStraight(next);
    if (f) flush++;
    if (s) straight++;
    if (f || s) cards.push(c);
  }
  return { cards, flush, straight };
}

/** The chance to hit on the next card, from the flop (47 unseen) or the turn (46 unseen). */
export function hitNextCard(outs: number, unseen: number): number {
  return outs / unseen;
}

/** The chance to hit by the river when you see both the turn and the river from the flop. */
export function hitByRiver(outs: number): number {
  return 1 - ((47 - outs) / 47) * ((46 - outs) / 46);
}

/**
 * The "rule of 2 and 4" shortcut: outs × 2 for one card, outs × 4 for two.
 * With more than 8 outs the ×4 version overshoots, so subtract (outs − 8).
 */
export function ruleOf2And4(outs: number, cardsToCome: 1 | 2): number {
  if (cardsToCome === 1) return (outs * 2) / 100;
  return (outs * 4 - Math.max(0, outs - 8)) / 100;
}

/** The share of the final pot you must win for a call to break even. */
export function potOddsNeeded(pot: number, toCall: number): number {
  return toCall / (pot + toCall);
}

/**
 * The expected value of calling, in chips, counting only this street:
 * you win the current pot (which includes the bet) with `equity`, and lose your call otherwise.
 */
export function callEV(equity: number, pot: number, toCall: number): number {
  return equity * pot - (1 - equity) * toCall;
}

/**
 * The smallest bet, as a fraction of the pot, that makes calling wrong for an
 * opponent with this equity on the next card. A bet B into pot P offers them B / (P + 2B).
 */
export function denyingBetFraction(equity: number): number {
  return equity / (1 - 2 * equity);
}

export interface DrawSpot {
  hole: Card[];
  board: Card[];
  outs: Outs;
}

/**
 * Deals random spots until one has a flush or straight draw and no made flush or straight,
 * so drills always ask a draw question.
 */
export function dealDrawSpot(rng: Rng, street: 'flop' | 'turn' = 'flop'): DrawSpot {
  const boardSize = street === 'flop' ? 3 : 4;
  for (let tries = 0; tries < 10_000; tries++) {
    const deck = biasTowardDraws(rng);
    const hole = deck.slice(0, 2);
    const board = deck.slice(2, 2 + boardSize);
    const known = [...hole, ...board];
    if (hasFlush(known) || hasStraight(known)) continue;
    const outs = countOuts(hole, board);
    if (outs.cards.length >= 4) return { hole, board, outs };
  }
  throw new Error('Could not deal a draw');
}

/** Half the time, start from a suited or connected hand, as real draws come from those. */
function biasTowardDraws(rng: Rng): Card[] {
  const deck = shuffle(fullDeck(), rng);
  if (rng() < 0.5) return deck;
  const first = deck[0];
  const i = deck.findIndex(
    (c, idx) =>
      idx > 0 &&
      (c.suit === first.suit || Math.abs(rankValue(c.rank) - rankValue(first.rank)) === 1),
  );
  const second = deck[i];
  const rest = deck.filter((_, idx) => idx !== 0 && idx !== i);
  return [first, second, ...rest];
}

export function describeDraw(outs: Outs): string {
  const parts: string[] = [];
  if (outs.flush >= 8) parts.push('a flush draw');
  if (outs.straight >= 8) parts.push('an open-ended straight draw');
  else if (outs.straight >= 4) parts.push('a gutshot straight draw');
  return parts.length ? parts.join(' plus ') : 'a draw';
}
