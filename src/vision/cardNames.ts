import type { Card } from '../hands/cards';
import { parseCards } from '../hands/exactCards';

/**
 * The card a model's class name stands for, such as "10H", "Th" or "as". Throws for a name
 * that is not a card, so a model with other labels fails when it loads, not while reading.
 */
export function cardOfName(name: string): Card {
  const code = name.trim().replace(/^10/, 'T');
  const card = parseCards(code.slice(0, -1).toUpperCase() + code.slice(-1).toLowerCase())[0];
  if (!card || code.length !== 2) throw new RangeError(`"${name}" is not a card name`);
  return card;
}
