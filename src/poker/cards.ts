export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;
export const SUITS = ['s', 'h', 'd', 'c'] as const;

export type Rank = (typeof RANKS)[number];
export type Suit = (typeof SUITS)[number];
export interface Card {
  rank: Rank;
  suit: Suit;
}

/** 2 → 0 … A → 12. */
export function rankValue(rank: Rank): number {
  return RANKS.indexOf(rank);
}

export function cardId(card: Card): string {
  return card.rank + card.suit;
}

export function parseCard(id: string): Card {
  const rank = id[0] as Rank;
  const suit = id[1] as Suit;
  if (!RANKS.includes(rank) || !SUITS.includes(suit)) throw new Error(`Bad card: ${id}`);
  return { rank, suit };
}

export function parseCards(ids: string): Card[] {
  return ids.trim().split(/\s+/).filter(Boolean).map(parseCard);
}

export function fullDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
}

export function remainingDeck(used: Card[]): Card[] {
  const taken = new Set(used.map(cardId));
  return fullDeck().filter((c) => !taken.has(cardId(c)));
}

/** A random-number source returning floats in [0, 1), so tests can pass a seeded one. */
export type Rng = () => number;

/** Small seeded generator (mulberry32) for repeatable drills and tests. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const SUIT_SYMBOL: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
