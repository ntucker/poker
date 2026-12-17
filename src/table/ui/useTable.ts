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
  // Loads the saved session (again for each new player count, a quick read). The table comes
  // from the one stored entity, which `setPlayers` refits at once, so a count change never
  // shows the stand-in while that read runs.
  useDLE(getTableSession, settings ? { players } : null);
  return useQuery(TableSession, { id: 'table' }) ?? fitToPlayers(undefined, players);
}
