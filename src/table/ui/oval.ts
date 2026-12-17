/**
 * Where things sit on the drawn table. Across, a share of the width, so the table fits any
 * screen without measuring it; down, points. The seats' centres lie on the oval's rim.
 */
export const OVAL = {
  /** The whole area, seats included. */
  height: 210,
  /** A seat's tap target. On the narrowest table (320 wide) `across` leaves half of one at each side. */
  seat: 44,
  /** The rim's half-width, as a share of the area's width. */
  across: 0.43,
  /** The rim's half-height. */
  down: 83,
  /** How far towards its seat the dealer button sits, as a share of the rim. */
  button: 0.6,
} as const;

/** A point on the rim, as offsets from the middle from -1 to 1 on each axis. */
export interface RimPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Where `seat` sits on the rim at a table of `players`: seat 0, the player, at the bottom, and
 * the rest in order of play, clockwise as seen from above.
 */
export function seatPoint(seat: number, players: number): RimPoint {
  const angle = Math.PI / 2 + (2 * Math.PI * seat) / players;
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

/** The box of `size` centred `share` of the way from the middle to `at` on the rim. */
export function placed(at: RimPoint, share: number, size: number) {
  const left = `${50 + at.x * share * OVAL.across * 100}%` as const;
  return {
    left,
    top: OVAL.height / 2 + at.y * share * OVAL.down - size / 2,
    marginLeft: -size / 2,
  };
}

/**
 * The rim drawn as an ellipse, `scale` of its full size, in the attributes an SVG ellipse takes:
 * across as a share of the width, like `placed`, so it needs no measuring.
 */
export function rimEllipse(scale: number) {
  return {
    cx: '50%',
    cy: OVAL.height / 2,
    rx: `${OVAL.across * scale * 100}%`,
    ry: OVAL.down * scale,
  } as const;
}
