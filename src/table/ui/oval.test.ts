import { describe, expect, it } from '@jest/globals';

import { PLAYER_COUNTS } from '../../players/players';
import { OVAL, placed, seatPoint } from './oval';

/** The narrowest table: a 360-point phone less the screen's 20-point margins. */
const NARROW = 320;

/** A seat's tap target as drawn on a table `width` points wide. */
function target(seat: number, players: number, width: number) {
  const box = placed(seatPoint(seat, players), 1, OVAL.seat);
  const left = (parseFloat(box.left) / 100) * width + box.marginLeft;
  return { left, top: box.top, right: left + OVAL.seat, bottom: box.top + OVAL.seat };
}

describe('seatPoint', () => {
  it('puts the player at the bottom and the next seat to act on their left', () => {
    expect(seatPoint(0, 9).x).toBeCloseTo(0);
    expect(seatPoint(0, 9).y).toBeCloseTo(1);
    expect(seatPoint(1, 9).x).toBeLessThan(0);
    expect(seatPoint(1, 9).y).toBeGreaterThan(0);
  });
});

describe('placed', () => {
  it.each(PLAYER_COUNTS)('keeps 44-point seats apart at %i players on a 360-wide phone', (n) => {
    for (let seat = 0; seat < n; seat++) {
      const a = target(seat, n, NARROW);
      const b = target((seat + 1) % n, n, NARROW);
      const apart =
        a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
      expect(apart).toBe(true);
    }
  });

  it('keeps every seat inside the table', () => {
    for (let seat = 0; seat < 9; seat++) {
      const box = target(seat, 9, NARROW);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(NARROW);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(OVAL.height);
    }
  });
});
