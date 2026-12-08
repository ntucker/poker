import { type Card, type Rank, RANKS, rankValue } from './cards';

/**
 * A starting hand in shorthand: "AKs" (suited), "QJo" (offsuit) or "77" (pair).
 * The higher rank always comes first.
 */
export type HandCode = string;

export function handCode(a: Card, b: Card): HandCode {
  const [hi, lo] = rankValue(a.rank) >= rankValue(b.rank) ? [a, b] : [b, a];
  if (hi.rank === lo.rank) return hi.rank + lo.rank;
  return hi.rank + lo.rank + (hi.suit === lo.suit ? 's' : 'o');
}

export interface HandShape {
  hi: Rank;
  lo: Rank;
  pair: boolean;
  suited: boolean;
  /** Ranks between the two cards: 0 for connectors like 87, 1 for one-gappers like 97. */
  gap: number;
}

export function handShape(code: HandCode): HandShape {
  const hi = code[0] as Rank;
  const lo = code[1] as Rank;
  const pair = hi === lo;
  return {
    hi,
    lo,
    pair,
    suited: code[2] === 's',
    gap: pair ? 0 : rankValue(hi) - rankValue(lo) - 1,
  };
}

/** All 169 distinct starting hands, as a 13×13 grid with aces first (like a range chart). */
export function allHandCodes(): HandCode[][] {
  const desc = [...RANKS].reverse();
  return desc.map((row, i) =>
    desc.map((col, j) => {
      if (i === j) return row + col;
      if (i < j) return row + col + 's'; // above the diagonal: suited
      return col + row + 'o'; // below: offsuit
    }),
  );
}

/** How many of the 1,326 two-card combinations a hand code covers. */
export function comboCount(code: HandCode): number {
  const { pair, suited } = handShape(code);
  if (pair) return 6;
  return suited ? 4 : 12;
}

/**
 * Parses range notation into the set of hand codes it covers:
 * "77+" (77 up to AA), "ATs+" (ATs up to AKs), "A5s-A2s", "KQo", "T9s".
 */
export function parseRange(notation: string): Set<HandCode> {
  const out = new Set<HandCode>();
  for (const raw of notation.split(',')) {
    const part = raw.trim();
    if (!part) continue;
    if (part.includes('-')) {
      const [from, to] = part.split('-');
      const a = handShape(from);
      const b = handShape(to);
      if (a.pair) {
        span(rankValue(b.hi), rankValue(a.hi)).forEach((v) => out.add(RANKS[v] + RANKS[v]));
      } else {
        const suffix = from.slice(2);
        span(rankValue(b.lo), rankValue(a.lo)).forEach((v) => out.add(a.hi + RANKS[v] + suffix));
      }
    } else if (part.endsWith('+')) {
      const base = handShape(part.slice(0, -1));
      if (base.pair) {
        span(rankValue(base.hi), 12).forEach((v) => out.add(RANKS[v] + RANKS[v]));
      } else {
        const suffix = part.slice(2, -1);
        span(rankValue(base.lo), rankValue(base.hi) - 1).forEach((v) =>
          out.add(base.hi + RANKS[v] + suffix),
        );
      }
    } else {
      out.add(part);
    }
  }
  return out;
}

function span(from: number, to: number): number[] {
  const out: number[] = [];
  for (let v = Math.min(from, to); v <= Math.max(from, to); v++) out.push(v);
  return out;
}
