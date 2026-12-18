import type { Card } from '../hands/cards';
import { parseCards } from '../hands/exactCards';

/**
 * The card a model's class name stands for, such as "10H", "Th" or "as". Throws for a name
 * that is not a card, so a model with other labels fails when it loads, not while reading.
 */
export function cardOfName(name: string): Card {
  const upper = name.trim().toUpperCase().replace(/^10/, 'T');
  // Outs writes a card as rank then suit, the suit in lower case: "Th".
  const [card, ...rest] = parseCards(upper.slice(0, -1) + upper.slice(-1).toLowerCase());
  if (!card || rest.length > 0) throw new RangeError(`"${name}" is not a card name`);
  return card;
}
