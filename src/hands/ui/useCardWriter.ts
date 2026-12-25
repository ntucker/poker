import { useLayoutEffect, useRef } from 'react';

import { sameCard, type Card } from '../cards';
import { dealt, formatCards } from '../exactCards';

type Cards = readonly [hole: readonly Card[], board: readonly Card[]];
type WriteCards = (hole: readonly Card[], board: readonly Card[]) => void;

/** Writes the page's cards; `elsewhere` runs a change to them made through other params. */
export interface CardWriter {
  readonly write: WriteCards;
  readonly elsewhere: (change: () => void) => void;
}

/**
 * Writes the page's cards so that changes made before the page shows the last one all count. The
 * page shows new cards a render after they are written, so two changes in between (a camera read
 * and a tap, or two reads) would both start from the cards on screen, and the later one would
 * undo the earlier. Each change is written as the cards it adds and takes away from each group,
 * applied to the cards last written while writes are still on their way.
 *
 * `most` is the most board cards the page takes: added cards past it are left out.
 */
export function useCardWriter(
  hole: readonly Card[],
  board: readonly Card[],
  most: number,
  write: WriteCards,
): CardWriter {
  // Set only while writes are on their way: the cards last written and the keys of the writes the
  // page hasn't shown yet, oldest first; or 'elsewhere' after a change through other params,
  // until the page shows it.
  const ahead = useRef<{ cards: Cards; unshown: string[] } | 'elsewhere'>(undefined);
  const shown = keyOf(hole, board);
  useLayoutEffect(() => {
    const current = ahead.current;
    if (current === undefined || current === 'elsewhere') return;
    const at = current.unshown.indexOf(shown);
    // Caught up, or showing cards set some other way: the screen is the base again.
    if (at < 0 || at === current.unshown.length - 1) ahead.current = undefined;
    else ahead.current = { ...current, unshown: current.unshown.slice(at + 1) };
  }, [shown]);
  // A change through other params shows with the next render: until then the cards written here
  // would undo it, so changes from here are dropped.
  useLayoutEffect(() => {
    if (ahead.current === 'elsewhere') ahead.current = undefined;
  });
  return {
    write: (nextHole, nextBoard) => {
      if (ahead.current === 'elsewhere') return;
      const [fromHole, fromBoard] = ahead.current?.cards ?? [hole, board];
      const added = [...missing(nextHole, hole), ...missing(nextBoard, board)];
      const cards = dealt(
        missing(fromHole, missing(hole, nextHole)),
        missing(fromBoard, missing(board, nextBoard)),
        added,
        most,
      );
      ahead.current = { cards, unshown: [...(ahead.current?.unshown ?? []), keyOf(...cards)] };
      write(...cards);
    },
    elsewhere: (change) => {
      ahead.current = 'elsewhere';
      change();
    },
  };
}

/** `cards` with each of `taken` taken out once: a link can hold a card twice. */
function missing(cards: readonly Card[], taken: readonly Card[]): Card[] {
  const left = [...taken];
  return cards.filter((card) => {
    const at = left.findIndex((other) => sameCard(other, card));
    if (at < 0) return true;
    left.splice(at, 1);
    return false;
  });
}

function keyOf(hole: readonly Card[], board: readonly Card[]): string {
  return `${formatCards(hole)}/${formatCards(board)}`;
}
