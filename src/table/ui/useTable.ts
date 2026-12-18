import { useDLE, useQuery } from '@data-client/react';

import { DEFAULT_PLAYERS } from '../../players/players';
import { getSettings } from '../../resources/Settings';
import {
  fitToPlayers,
  getTableSession,
  TableSession,
  type HandStamp,
} from '../../resources/TableSession';
import type { JudgedTable } from '../../opponents/traits';
import type { PlayedTable } from '../hand';

export interface TableState {
  /** The table, what each seat has done this hand, and the hand's stamp for changing it. */
  readonly table: PlayedTable & JudgedTable & HandStamp;
  /**
   * Whether `table` is the saved one. Until it is, it is a stand-in to draw, and nothing may
   * change it: a change would be made to a table the player doesn't have.
   */
  readonly ready: boolean;
}

/** The player's saved table; before it is read, an empty stand-in for the count in Settings. */
export function useTable(): TableState {
  const settings = useDLE(getSettings).data;
  const players = settings?.players ?? DEFAULT_PLAYERS;
  // Loads the saved session (again for each new player count, a quick read). The table comes
  // from the one stored entity, which `setPlayers` refits at once, so a count change never
  // shows the stand-in while that read runs.
  useDLE(getTableSession, settings ? { players } : null);
  const session = useQuery(TableSession, { id: 'table' });
  return session && settings
    ? { table: session, ready: true }
    : { table: fitToPlayers(undefined, players), ready: false };
}
