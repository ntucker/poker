import { useLayoutEffect, useRef } from 'react';

import type { Card } from '../cards';
import { dealt, formatCards, holds } from '../exactCards';

type Cards = readonly [hole: readonly Card[], board: readonly Card[]];
type WriteCards = (hole: readonly Card[], board: readonly Card[]) => void;

/**
 * Writes the page's cards so that changes made before the page shows the last one all count. The
 * page shows new cards a render after they are written, so two changes in between (a camera read
 * and a tap, or two reads) would both start from the cards on screen, and the later one would
 * undo the earlier. Each change is written as the cards it adds and takes away, applied to the
 * cards last written while writes are still on their way.
 *
 * `most` is the most board cards the page takes.
 */
export function useCardWriter(
  hole: readonly Card[],
  board: readonly Card[],
  most: number,
  write: WriteCards,
): WriteCards {
  // Set only while writes are on their way: the cards last written, and the keys of the writes
  // the page hasn't shown yet, oldest first.
  const ahead = useRef<{ cards: Cards; unshown: string[] }>(undefined);
  const shown = keyOf(hole, board);
  useLayoutEffect(() => {
    const current = ahead.current;
    const at = current?.unshown.indexOf(shown) ?? -1;
    const unshown = current?.unshown.slice(at + 1) ?? [];
    // Caught up, or showing cards set some other way: the screen is the base again.
    ahead.current = current && at >= 0 && unshown.length > 0 ? { ...current, unshown } : undefined;
  }, [shown]);
  return (nextHole, nextBoard) => {
    const before = [...hole, ...board];
    const after = [...nextHole, ...nextBoard];
    const kept = (cards: readonly Card[]) =>
      cards.filter((card) => !holds(before, card) || holds(after, card));
    const [fromHole, fromBoard] = ahead.current?.cards ?? [hole, board];
    const added = after.filter((card) => !holds(before, card));
    const cards = dealt(kept(fromHole), kept(fromBoard), added, most);
    ahead.current = {
      cards,
      unshown: [...(ahead.current?.unshown ?? []), keyOf(...cards)],
    };
    write(...cards);
  };
}

function keyOf(hole: readonly Card[], board: readonly Card[]): string {
  return `${formatCards(hole)}/${formatCards(board)}`;
}
