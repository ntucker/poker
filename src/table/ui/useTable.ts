import { useDLE, useQuery } from '@data-client/react';

import { DEFAULT_PLAYERS } from '../../players/players';
import { getSettings } from '../../resources/Settings';
import { fitToPlayers, getTableSession, TableSession } from '../../resources/TableSession';

/**
 * The player's saved table and hand. Before it is read, an empty table for the player count
 * in Settings.
 */
export function useTable() {
  const settings = useDLE(getSettings).data;
  const players = settings?.players ?? DEFAULT_PLAYERS;
  // Reads the saved session once; after that `setPlayers` and the session's own changes keep
  // the one stored entity current, so it is read from the store rather than per player count.
  useDLE(getTableSession, settings ? { players } : null);
  return useQuery(TableSession, { id: 'table' }) ?? fitToPlayers(undefined, players);
}
