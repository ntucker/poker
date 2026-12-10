/** The table sizes the player row offers. */
export const PLAYER_COUNTS = [2, 3, 4, 5, 6, 7, 8, 9] as const;
export type PlayerCount = (typeof PLAYER_COUNTS)[number];

/** The count assumed until the player picks one: a full table. */
export const DEFAULT_PLAYERS: PlayerCount = 9;

export function isPlayerCount(value: unknown): value is PlayerCount {
  return PLAYER_COUNTS.includes(value as PlayerCount);
}
