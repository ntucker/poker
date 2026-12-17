import { Endpoint, Entity } from '@data-client/endpoint';

import { DEFAULT_PLAYABILITY_WEIGHT, isPlayabilityWeight } from '../hands/tiers';
import { DEFAULT_PLAYERS, isPlayerCount, type PlayerCount } from '../players/players';
import { loadSaved, save } from '../storage/device';
import { fitToPlayers, loadForPlayers, TableSession } from './TableSession';

/** Choices the player makes once and every screen shares, saved on the device. */
export class Settings extends Entity {
  readonly id = 'device';
  /**
   * Players dealt in at the player's table. The saved table must always match it, so anything
   * that writes it goes through `loadForPlayers` or `fitToPlayers` (as `setPlayers` does), which
   * refit the table in the same step.
   */
  readonly players: PlayerCount = DEFAULT_PLAYERS;
  /**
   * How much a hand's playability counts next to its win rate when ranking
   * tiers. Kept apart from the player count so the player can choose how to
   * look at the math.
   */
  readonly playabilityWeight: number = DEFAULT_PLAYABILITY_WEIGHT;

  static key = 'Settings';
}

type Saved = Pick<Settings, 'players' | 'playabilityWeight'>;

const SAVED = 'settings';

/** The settings before anything is read or chosen. */
export const DEFAULT_SETTINGS: Saved = {
  players: DEFAULT_PLAYERS,
  playabilityWeight: DEFAULT_PLAYABILITY_WEIGHT,
};

/** Saved settings as the Settings entity. */
const withId = (saved: Saved) => ({ id: 'device' as const, ...saved });

function current(): Saved {
  const saved = loadSaved(SAVED) as Partial<Record<keyof Saved, unknown>> | undefined;
  return {
    players: isPlayerCount(saved?.players) ? saved.players : DEFAULT_SETTINGS.players,
    playabilityWeight: isPlayabilityWeight(saved?.playabilityWeight)
      ? saved.playabilityWeight
      : DEFAULT_SETTINGS.playabilityWeight,
  };
}

/** The saved settings; read once, then kept in the store. */
export const getSettings = new Endpoint(async () => withId(current()), {
  schema: Settings,
  name: 'getSettings',
  dataExpiryLength: Infinity,
});

/**
 * Set the player count, shown at once and saved on the device. The table is
 * set up for the new count in the same step, so no screen shows a table for
 * the old one.
 */
export const setPlayers = new Endpoint(
  async ({ players }: { players: PlayerCount }) => {
    const next = { ...current(), players };
    save(SAVED, next);
    return { settings: withId(next), table: loadForPlayers(players) };
  },
  {
    schema: { settings: Settings, table: TableSession },
    name: 'setPlayers',
    sideEffect: true,
    getOptimisticResponse(snap, { players }) {
      const known = snap.get(Settings, { id: 'device' });
      const { playabilityWeight } = known ?? DEFAULT_SETTINGS;
      return {
        settings: withId({ players, playabilityWeight }),
        table: fitToPlayers(snap.get(TableSession, { id: 'table' }), players),
      };
    },
  },
);
