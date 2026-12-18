/** The flop's card count: the board's first cards come down together. */
export const FLOP = 3;

/** What to pick next, or nothing once the board is down. */
export function pickPrompt(
  holeCards: number,
  boardCards: number,
  most: number,
): string | undefined {
  if (holeCards < 2) return 'Pick your two cards';
  // Only a link can hold more cards than this: the cards show, to be put back.
  if (holeCards > 2 || boardCards >= most) return undefined;
  if (boardCards < FLOP) return 'Pick the flop';
  return boardCards === FLOP ? 'Add the turn card' : 'Add the river card';
}
