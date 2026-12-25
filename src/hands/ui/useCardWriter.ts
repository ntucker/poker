import { useLayoutEffect, useRef } from 'react';

import { sameCard, type Card } from '../cards';
import { dealt, formatCards } from '../exactCards';

type Cards = readonly [hole: readonly Card[], board: readonly Card[]];
type WriteCards = (hole: readonly Card[], board: readonly Card[]) => void;

/**
 * Writes the page's cards. `elsewhere` runs `change`, which sets them through other params to
 * `shows`: writes from here are dropped until the page shows cards other than those on screen
 * when it ran, since they would start from the cards the change replaces.
 */
export interface CardWriter {
  readonly write: WriteCards;
  readonly elsewhere: (shows: Cards, change: () => void) => void;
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
  // Set only while a change is on its way: the cards last written and the keys of the writes the
  // page hasn't shown yet, oldest first; or, after a change through other params, the cards on
  // screen then, until the page shows different ones.
  const ahead = useRef<{ cards: Cards; unshown: string[] } | { elsewhereFrom: string }>(undefined);
  const shown = keyOf(hole, board);
  useLayoutEffect(() => {
    const current = ahead.current;
    if (current === undefined) return;
    if ('elsewhereFrom' in current) {
      if (current.elsewhereFrom !== shown) ahead.current = undefined;
      return;
    }
    const at = current.unshown.indexOf(shown);
    // Caught up, or showing cards set some other way: the screen is the base again.
    if (at < 0 || at === current.unshown.length - 1) ahead.current = undefined;
    else ahead.current = { ...current, unshown: current.unshown.slice(at + 1) };
  }, [shown]);
  return {
    write: (nextHole, nextBoard) => {
      const current = ahead.current;
      // Written from cards the other change replaces, so it would undo that change.
      if (current && 'elsewhereFrom' in current) return;
      const addedHole = missing(nextHole, hole);
      const addedBoard = missing(nextBoard, board);
      // With nothing on its way the cards asked for are kept in the order given, so putting back
      // one copy of a duplicate doesn't reorder the rest; otherwise the cards taken away are taken
      // from the cards last written.
      const [fromHole, fromBoard] = current
        ? [
            missing(current.cards[0], missing(hole, nextHole)),
            missing(current.cards[1], missing(board, nextBoard)),
          ]
        : [missingFromEnd(nextHole, addedHole), missingFromEnd(nextBoard, addedBoard)];
      const cards = dealt(fromHole, fromBoard, [...addedHole, ...addedBoard], most);
      ahead.current = { cards, unshown: [...(current?.unshown ?? []), keyOf(...cards)] };
      write(...cards);
    },
    elsewhere: (shows, change) => {
      // A change that leaves the cards on screen as they are, with no write on its way, has nothing
      // for a write to undo, and would never release the hold.
      if (ahead.current || keyOf(...shows) !== shown) ahead.current = { elsewhereFrom: shown };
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

/** `missing`, taking the last copies: cards added come after the ones kept. */
function missingFromEnd(cards: readonly Card[], taken: readonly Card[]): Card[] {
  return missing([...cards].reverse(), taken).reverse();
}

function keyOf(hole: readonly Card[], board: readonly Card[]): string {
  return `${formatCards(hole)}/${formatCards(board)}`;
}
