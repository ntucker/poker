import type { Card, Rank, Suit } from '../hands/cards';

const NAME = /^(10|[AKQJT2-9])([SHDC])$/;

/**
 * The card a model's class name stands for, such as "10H", "Th" or "as". Throws for a name
 * that is not a card, so a model with other labels fails when it loads, not while reading.
 */
export function cardOfName(name: string): Card {
  const match = NAME.exec(name.trim().toUpperCase());
  if (!match) throw new RangeError(`"${name}" is not a card name`);
  return {
    rank: (match[1] === '10' ? 'T' : match[1]) as Rank,
    suit: match[2]!.toLowerCase() as Suit,
  };
}
