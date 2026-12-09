/** The table sizes the player row offers. */
export const PLAYER_COUNTS = [2, 3, 4, 5, 6, 7, 8, 9] as const;
export type PlayerCount = (typeof PLAYER_COUNTS)[number];

/** The count assumed until the player picks one: a full table. */
export const DEFAULT_PLAYERS: PlayerCount = 9;

/**
 * Table sizes that share starting-hand advice: a full table (7 to 9 players),
 * a short table (4 to 6) and heads-up or three-handed play (2 to 3).
 */
export type Band = 'full' | 'short' | 'tiny';

export const BAND_RANGE: Readonly<Record<Band, readonly [number, number]>> = {
  full: [7, 9],
  short: [4, 6],
  tiny: [2, 3],
};

export function bandOf(players: PlayerCount): Band {
  if (players >= 7) return 'full';
  if (players >= 4) return 'short';
  return 'tiny';
}

export function isPlayerCount(value: unknown): value is PlayerCount {
  return PLAYER_COUNTS.includes(value as PlayerCount);
}
