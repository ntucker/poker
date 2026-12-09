import { Endpoint, Entity } from '@data-client/endpoint';

import { DEFAULT_PLAYERS, isPlayerCount, type PlayerCount } from '../players/players';
import { loadSaved, save } from '../storage/device';

/** Choices the player makes once and every screen shares, saved on the device. */
export class Settings extends Entity {
  readonly id = 'device';
  /** Players dealt in at the player's table. */
  readonly players: PlayerCount = DEFAULT_PLAYERS;

  static key = 'Settings';
}

const SAVED = 'settings';

function current(): { id: 'device'; players: PlayerCount } {
  const saved = loadSaved(SAVED) as { players?: unknown } | undefined;
  return { id: 'device', players: isPlayerCount(saved?.players) ? saved.players : DEFAULT_PLAYERS };
}

/** The saved settings; read once, then kept in the store. */
export const getSettings = new Endpoint(async () => current(), {
  schema: Settings,
  name: 'getSettings',
  dataExpiryLength: Infinity,
});

/** Set the player count, shown at once and saved on the device. */
export const setPlayers = new Endpoint(
  async ({ players }: { players: PlayerCount }) => {
    const next = { ...current(), players };
    save(SAVED, { players });
    return next;
  },
  {
    schema: Settings,
    name: 'setPlayers',
    sideEffect: true,
    getOptimisticResponse(_snap, { players }) {
      return { id: 'device' as const, players };
    },
  },
);
