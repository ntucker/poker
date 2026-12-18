/**
 * Strength classes measured on the board (part 3 of `docs/plans/opponent-model.md`): a holding's
 * class is its place among every holding the board allows, so "top 5%" means the same thing on a
 * paired board as on a dry one. Cards are evaluator numbers (see `hands/math/evaluate.ts`).
 */
import { TOTAL_DEALS } from '../../hands/cards';
import { HOLDINGS } from '../../hands/holdings';
import { add, dealt, scoreWith } from '../../hands/math/evaluate';

/**
 * Where each class ends, as the share of holdings that score strictly higher: the top 5%, the
 * next 15%, the next 30%, and the rest.
 */
export const CLASS_CUTS = [0.05, 0.2, 0.5] as const;
/** The number of strength classes: class 0 is the strongest. */
export const CLASSES = CLASS_CUTS.length + 1;
/** The streets from the flop on, in order: a holding has a strength on each. */
export const STREETS = ['flop', 'turn', 'river'] as const;
export type Street = (typeof STREETS)[number];
/** The river's place in `STREETS`: no draw is left on it. */
export const RIVER = STREETS.indexOf('river');
export const [FLOP, TURN] = [STREETS.indexOf('flop'), STREETS.indexOf('turn')];

/** A draw needs this many of the next cards to move it into `DRAW_CLASS` or better. */
export const DRAW_OUTS = 8;
/** The class a draw hopes to reach: class 1 or better is the top 20%. */
export const DRAW_CLASS = 1;

/**
 * A holding's strength on one street: its class, and on the flop and turn whether it draws.
 * Packed as class × 2 + draw, so 0 to 7; only classes above `DRAW_CLASS` can draw, and the river
 * never does.
 */
export type Strength = number;
/** The number of `Strength` values. */
export const STRENGTHS = CLASSES * 2;
/** Marks a holding that uses a board card, so has no strength on that board. */
export const BLOCKED = 255;

export const strengthOf = (cls: number, draws: boolean): Strength => cls * 2 + (draws ? 1 : 0);
/** Whether a hand of class `cls` can draw on street `street` (a place in `STREETS`). */
export const canDraw = (cls: number, street: number) => cls > DRAW_CLASS && street < RIVER;
export const classOf = (strength: Strength): number => strength >> 1;
export const drawsOf = (strength: Strength): boolean => (strength & 1) === 1;
/** A strength's name where policies are written out: `c2` for class 2, `c2draw` drawing. */
export const strengthName = (cls: number, draws: boolean) => `c${cls}${draws ? 'draw' : ''}`;

/** The class of a holding that `higher` of `total` holdings beat outright. */
export function classOfPlace(higher: number, total: number): number {
  const place = higher / total;
  let cls = 0;
  while (cls < CLASS_CUTS.length && place >= CLASS_CUTS[cls]!) cls++;
  return cls;
}

/** For two cards, where their pair sits in a 52 × 52 table: the turn and river of a flop. */
export const pairIndex = (a: number, b: number) => (a < b ? a * 52 + b : b * 52 + a);

/**
 * Every holding's strength on one flop, on each of its turns, and on each of its rivers, with
 * every holding's river score for the showdown. Building one takes about a tenth of a second,
 * so a simulation builds each flop once and deals many hands on it.
 */
export class FlopStrengths {
  /** Strength on the flop, by holding; `BLOCKED` for holdings using a flop card. */
  readonly flop: Uint8Array;
  /** Strength on the turn, by turn card × 1,326 + holding. */
  readonly turn: Uint8Array;
  /** Class on the river, by `pairIndex(turn, river)` × 1,326 + holding. */
  readonly river: Uint8Array;
  /** Score on the river, laid out as `river`. */
  readonly riverScore: Int32Array;

  constructor(readonly cards: readonly [number, number, number]) {
    this.flop = new Uint8Array(TOTAL_DEALS).fill(BLOCKED);
    this.turn = new Uint8Array(52 * TOTAL_DEALS).fill(BLOCKED);
    this.river = new Uint8Array(52 * 52 * TOTAL_DEALS).fill(BLOCKED);
    this.riverScore = new Int32Array(52 * 52 * TOTAL_DEALS);
    const left = Array.from({ length: 52 }, (_, c) => c).filter((c) => !cards.includes(c));

    const scores = new Int32Array(TOTAL_DEALS);
    // Rivers first: the turn's draw flags count rivers, and the flop's count turns. For each
    // turn card and holding, the rivers that put the holding in the draw class or better.
    const riverOuts = new Uint8Array(52 * TOTAL_DEALS);
    for (const [t, turnCard] of left.entries()) {
      for (const riverCard of left.slice(t + 1)) {
        const board = [...cards, turnCard, riverCard];
        const offset = pairIndex(turnCard, riverCard) * TOTAL_DEALS;
        const live = scoreBoard(board, scores);
        classify(live, scores, (holding, cls) => {
          this.river[offset + holding] = cls;
          this.riverScore[offset + holding] = scores[holding]!;
          if (cls <= DRAW_CLASS) {
            riverOuts[turnCard * TOTAL_DEALS + holding]!++;
            riverOuts[riverCard * TOTAL_DEALS + holding]!++;
          }
        });
      }
    }
    // For each holding, the turns that put it in the draw class or better.
    const turnOuts = new Uint8Array(TOTAL_DEALS);
    for (const turnCard of left) {
      const live = scoreBoard([...cards, turnCard], scores);
      const offset = turnCard * TOTAL_DEALS;
      classify(live, scores, (holding, cls) => {
        this.turn[offset + holding] = withDraw(cls, riverOuts[offset + holding]!, TURN);
        if (cls <= DRAW_CLASS) turnOuts[holding]!++;
      });
    }
    const live = scoreBoard(cards, scores);
    classify(live, scores, (holding, cls) => {
      this.flop[holding] = withDraw(cls, turnOuts[holding]!, FLOP);
    });
  }

  /** The class of `holding` on the river `turnCard`, `riverCard`. */
  riverClass(holding: number, turnCard: number, riverCard: number): number {
    return this.river[pairIndex(turnCard, riverCard) * TOTAL_DEALS + holding]!;
  }

  /** The score of `holding` on the river `turnCard`, `riverCard`. */
  riverScoreOf(holding: number, turnCard: number, riverCard: number): number {
    return this.riverScore[pairIndex(turnCard, riverCard) * TOTAL_DEALS + holding]!;
  }
}

/**
 * A strength from a class and how many next cards reach the draw class. A holding counts the
 * next cards it cannot see itself: its own two cards are never a next card, since no holding
 * using a card has a strength on a board with that card.
 */
function withDraw(cls: number, outs: number, street: number): Strength {
  return strengthOf(cls, canDraw(cls, street) && outs >= DRAW_OUTS);
}

/** Scores every holding that uses no `board` card into `scores`; returns those holdings. */
function scoreBoard(board: readonly number[], scores: Int32Array): number[] {
  const boardHand = dealt();
  for (const card of board) add(boardHand, card);
  const scratch = dealt();
  const live: number[] = [];
  HOLDINGS.forEach(([a, b], holding) => {
    if (board.includes(a) || board.includes(b)) return;
    scores[holding] = scoreWith(scratch, boardHand, a, b);
    live.push(holding);
  });
  return live;
}

/**
 * Calls `each` with every live holding's class: its place is the share of live holdings that
 * score strictly higher, so holdings that tie share the best place among them.
 */
function classify(
  live: readonly number[],
  scores: Int32Array,
  each: (holding: number, cls: number) => void,
) {
  const sorted = Int32Array.from(live, (holding) => scores[holding]!).sort();
  for (const holding of live) {
    const higher = sorted.length - firstAbove(sorted, scores[holding]!);
    each(holding, classOfPlace(higher, live.length));
  }
}

/** The index of the first entry of ascending `sorted` above `score`. */
function firstAbove(sorted: Int32Array, score: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle]! <= score) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The strength of a street's strength index: on the river the index is the class. */
export const strengthAt = (street: number, index: number) =>
  street === RIVER ? strengthOf(index, false) : index;
