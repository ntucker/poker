import { useLayoutEffect, useRef, useState } from 'react';

import type { Card } from '../hands/cards';
import { CardVotes } from './votes';

/**
 * A stable `see` for each look's cards while the camera is open. It votes across looks and
 * calls the latest `onRead` with the cards each look makes steady. Once the camera closes, a
 * look still on its way is dropped, so it can't undo a card picked by hand afterwards.
 */
export function useCardVotes(
  onRead: (cards: readonly Card[]) => void,
): (seen: readonly Card[]) => void {
  const latest = useRef<typeof onRead | undefined>(onRead);
  // Cleared on every commit and set again by the next, so only an unmount leaves it cleared.
  useLayoutEffect(() => {
    latest.current = onRead;
    return () => {
      latest.current = undefined;
    };
  });
  const [see] = useState(() => {
    const votes = new CardVotes();
    return (seen: readonly Card[]) => {
      const read = latest.current;
      if (!read) return;
      const steady = votes.add(seen);
      if (steady.length > 0) read(steady);
    };
  });
  return see;
}
