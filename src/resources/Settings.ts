import { Endpoint, Entity } from '@data-client/endpoint';

import { DEFAULT_PLAYERS, isPlayerCount, type PlayerCount } from '../players/players';
import { loadSaved, save } from '../storage/device';

/** How much playability counts next to win rate until the player changes it. */
export const DEFAULT_PLAYABILITY_WEIGHT = 1;

/** Choices the player makes once and every screen shares, saved on the device. */
export class Settings extends Entity {
  readonly id = 'device';
  /** Players dealt in at the player's table. */
  readonly players: PlayerCount = DEFAULT_PLAYERS;
  /**
   * How much a hand's playability counts next to its win rate when ranking
   * tiers: 0 ignores it, 1 is the default, 2 doubles it. Kept apart from the
   * player count so the player can choose how to look at the math.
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

const isWeight = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 2;

function current(): Saved {
  const saved = loadSaved(SAVED) as Partial<Record<keyof Saved, unknown>> | undefined;
  return {
    players: isPlayerCount(saved?.players) ? saved.players : DEFAULT_SETTINGS.players,
    playabilityWeight: isWeight(saved?.playabilityWeight)
      ? saved.playabilityWeight
      : DEFAULT_SETTINGS.playabilityWeight,
  };
}

/** The saved settings; read once, then kept in the store. */
export const getSettings = new Endpoint(async () => ({ id: 'device' as const, ...current() }), {
  schema: Settings,
  name: 'getSettings',
  dataExpiryLength: Infinity,
});

/** Set the player count, shown at once and saved on the device. */
export const setPlayers = new Endpoint(
  async ({ players }: { players: PlayerCount }) => {
    const next = { ...current(), players };
    save(SAVED, next);
    return { id: 'device' as const, ...next };
  },
  {
    schema: Settings,
    name: 'setPlayers',
    sideEffect: true,
    getOptimisticResponse(snap, { players }) {
      const known = snap.get(Settings, { id: 'device' });
      const playabilityWeight = known?.playabilityWeight ?? DEFAULT_SETTINGS.playabilityWeight;
      return { id: 'device' as const, players, playabilityWeight };
    },
  },
);
