import { useLayoutEffect, useRef } from 'react';

import { sameCard, type Card } from '../cards';
import { dealt, formatCards } from '../exactCards';

type Cards = readonly [hole: readonly Card[], board: readonly Card[]];
type WriteCards = (hole: readonly Card[], board: readonly Card[]) => void;
/** Whether the page shows a change made through other params. */
type Done = (hole: readonly Card[], board: readonly Card[]) => boolean;

/**
 * Writes the page's cards. `elsewhere` runs `change`, which sets them through other params: the
 * writes still on their way are forgotten, and writes from here are dropped until the page shows
 * cards that `done` accepts, since they would start from the cards the change replaces. The
 * change must make `done` true, or writes stay dropped.
 */
export interface CardWriter {
  readonly write: WriteCards;
  readonly elsewhere: (done: Done, change: () => void) => void;
}

/**
 * Writes the page's cards so that changes made before the page shows the last one all count. The
 * page shows new cards a render after they are written, so two changes in between (a camera read
 * and a tap, or two reads) would both start from the cards on screen, and the later one would
 * undo the earlier. Each change is written as the cards it adds and takes away from each group,
 * applied to the cards last written while writes are still on their way, each card in the group
 * it was added to.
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
  // page hasn't shown yet, oldest first; or, after a change through other params, what the page
  // must show for it to be done.
  const ahead = useRef<{ cards: Cards; unshown: string[] } | { elsewhere: Done }>(undefined);
  const shown = keyOf(hole, board);
  // Checked on every render: a render for something else, or showing only some of the cards,
  // leaves the change on its way.
  useLayoutEffect(() => {
    const current = ahead.current;
    if (current && 'elsewhere' in current && current.elsewhere(hole, board))
      ahead.current = undefined;
  });
  // Also checked when the board limit changes: it can trim the board without changing the cards
  // shown (the Table moving back a street), and the cards last written then hold too many.
  useLayoutEffect(() => {
    const current = ahead.current;
    if (current === undefined || 'elsewhere' in current) return;
    // Cards last written with more board cards than the page now takes are no base for the next.
    // Writes still on their way are dropped with them; a card they added comes again with the
    // camera's next look, and the street only moves back by a tap.
    if (current.cards[1].length > most) {
      ahead.current = undefined;
      return;
    }
    const at = current.unshown.indexOf(shown);
    // Caught up, or showing cards set some other way: the screen is the base again.
    if (at < 0 || at === current.unshown.length - 1) ahead.current = undefined;
    else ahead.current = { ...current, unshown: current.unshown.slice(at + 1) };
  }, [shown, most]);
  return {
    write: (nextHole, nextBoard) => {
      const current = ahead.current;
      // Written from cards the other change replaces, so it would undo that change.
      if (current && 'elsewhere' in current) return;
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
      // Each card keeps the group it was added to. Hand cards fill only free hand slots (a board
      // limit of its own length lets the board take none). Board cards are dropped while the hand
      // isn't full, since one added while the hand looked full is stale once a hand card has
      // gone; otherwise they fill the board up to `most` of the latest cards.
      const [hand] = dealt(fromHole, fromBoard, addedHole, fromBoard.length);
      const cards: Cards =
        hand.length < 2 ? [hand, fromBoard] : dealt(hand, fromBoard, addedBoard, most);
      // Nothing new (such as a stale read dropped): no write.
      if (keyOf(...cards) === keyOf(...(current?.cards ?? [hole, board]))) return;
      ahead.current = { cards, unshown: [...(current?.unshown ?? []), keyOf(...cards)] };
      write(...cards);
    },
    elsewhere: (done, change) => {
      ahead.current = done(hole, board) ? undefined : { elsewhere: done };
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
