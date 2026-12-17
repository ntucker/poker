import { useDLE, useQuery } from '@data-client/react';

import { DEFAULT_PLAYERS } from '../../players/players';
import { getSettings } from '../../resources/Settings';
import { fitToPlayers, getTableSession, TableSession } from '../../resources/TableSession';
import type { HandState } from '../hand';
import type { Table } from '../table';

export interface TableState {
  readonly table: Table;
  /** What each seat has done this hand. */
  readonly hand: HandState;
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
  if (session && settings) return { table: session, hand: session.hand, ready: true };
  const standIn = fitToPlayers(undefined, players);
  return { table: standIn, hand: standIn.hand, ready: false };
}
