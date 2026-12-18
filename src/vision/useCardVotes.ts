import { useLayoutEffect, useRef, useState } from 'react';

import type { CardRead, CardSighting } from './reader';
import { CardVotes } from './votes';

/**
 * A stable `see` for each look's sightings while the camera is open. It votes across looks and
 * calls the latest `onRead` with the cards each look makes steady.
 */
export function useCardVotes(
  onRead: (reads: readonly CardRead[]) => void,
): (sightings: readonly CardSighting[]) => void {
  const latest = useRef(onRead);
  useLayoutEffect(() => {
    latest.current = onRead;
  });
  const [see] = useState(() => {
    const votes = new CardVotes();
    return (sightings: readonly CardSighting[]) => {
      const reads = votes.add(sightings);
      if (reads.length > 0) latest.current(reads);
    };
  });
  return see;
}
