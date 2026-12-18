import { useLayoutEffect, useRef, useState } from 'react';

import type { Card } from '../hands/cards';
import { CardVotes } from './votes';

/**
 * A stable `see` for each look's cards while the camera is open. It votes across looks and
 * calls the latest `onRead` with the cards each look makes steady.
 */
export function useCardVotes(
  onRead: (cards: readonly Card[]) => void,
): (seen: readonly Card[]) => void {
  const latest = useRef(onRead);
  useLayoutEffect(() => {
    latest.current = onRead;
  });
  const [see] = useState(() => {
    const votes = new CardVotes();
    return (seen: readonly Card[]) => {
      const steady = votes.add(seen);
      if (steady.length > 0) latest.current(steady);
    };
  });
  return see;
}
