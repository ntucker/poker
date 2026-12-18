import { describe, expect, it } from '@jest/globals';

import { handOfKey, TOTAL_DEALS } from '../../hands/cards';
import { HOLDINGS } from '../../hands/holdings';
import { seededRandom } from '../../hands/math/simulate';
import { band, topShare } from '../range';
import orders from './orders.json';
import { DEPTHS } from './afterFlop';
import { flopFamilies } from './deals';
import { dealCards, holdingDraw, seatDeal, showdownShare } from './multiwayDeals';
import {
  BAND_GRID,
  BANDS,
  blockOffset,
  countBracket,
  gameOffset,
  MULTIWAY_VALUES,
  multiwayValueAt,
  OPPONENT_COUNTS,
  projectedBand,
  type MultiwayKey,
} from './multiwayTable';
import { FlopStrengths } from './strength';

const order = orders.orders.default.order.map(handOfKey);

describe('projectedBand', () => {
  it('reads a range as the band holding 10% to 90% of its weight', () => {
    expect(projectedBand([band(order, 0.12, 0.25)], order)).toEqual({ from: 0.12, to: 0.25 });
    // Half trust in a top-12% raise leaves 56% of the weight in the top 12% and 44% spread over
    // the rest: its 90% point sits far below the 12% cut.
    const raise = topShare(order, 0.12);
    const half = raise.map((w) => 0.5 * w + 0.5 * 0.12);
    const soft = projectedBand([half], order);
    expect(soft.from).toBe(0);
    expect(soft.to).toBeGreaterThanOrEqual(0.5);
  });

  it('averages the seats’ cuts', () => {
    const seats = [band(order, 0, 0.05), band(order, 0.25, 0.5)];
    expect(projectedBand(seats, order)).toEqual({ from: 0.12, to: 0.25 });
  });

  it('never makes an empty band', () => {
    const tiny = new Float64Array(TOTAL_DEALS);
    tiny[HOLDINGS.findIndex(([a, b]) => a === 0 && b === 13)] = 1;
    const projected = projectedBand([tiny], order);
    expect(projected.to).toBeGreaterThan(projected.from);
  });
});

describe('multiwayValueAt', () => {
  // Every value is its count's place times 10 plus its depth's place; all-in is the place alone.
  const values = new Float32Array(MULTIWAY_VALUES);
  OPPONENT_COUNTS.forEach((_, c) =>
    BANDS.forEach((_, b) => {
      const at = blockOffset(c, b);
      values[at] = c * 10;
      for (let g = 1; g < MULTIWAY_VALUES / (OPPONENT_COUNTS.length * BANDS.length); g++) {
        values[at + g] = c * 10 + 1 + ((g - 1) % DEPTHS.length);
      }
    }),
  );
  const key: MultiwayKey = {
    opponents: 4,
    band: { from: 0.12, to: 0.5 },
    line: 'calledRaise',
    place: 'middle',
    level: 'paysOff',
  };

  it('reads between stored depths and counts', () => {
    expect(multiwayValueAt(values, key, 0)).toBe(20);
    expect(multiwayValueAt(values, key, 4)).toBe(23);
    expect(multiwayValueAt(values, key, 6)).toBe(23.5);
    // 5 opponents sit halfway between the stored 4 and 6.
    expect(multiwayValueAt(values, { ...key, opponents: 5 }, 4)).toBe(28);
    expect(() => multiwayValueAt(values, { ...key, opponents: 9 }, 4)).toThrow('2 to 8');
  });

  it('reads a band with no value as the next wider one', () => {
    const narrow = { from: 0, to: BAND_GRID[1]! };
    const b = BANDS.findIndex((x) => x.from === narrow.from && x.to === narrow.to);
    const holes = values.slice();
    const c = OPPONENT_COUNTS.indexOf(8);
    holes.fill(NaN, blockOffset(c, b), blockOffset(c, b + 1));
    const wider = BANDS.findIndex((x) => x.from === 0 && x.to === BAND_GRID[2]);
    holes[blockOffset(c, wider) + gameOffset(key.line, key.place, key.level)] = -7;
    expect(multiwayValueAt(holes, { ...key, opponents: 8, band: narrow }, 1)).toBe(-7);
  });

  it('reads between counts in one band, widened for the count that needs it', () => {
    const narrow = { from: 0, to: BAND_GRID[1]! };
    const b = BANDS.findIndex((x) => x.from === narrow.from && x.to === narrow.to);
    const wider = BANDS.findIndex((x) => x.from === 0 && x.to === BAND_GRID[2]);
    const [four, six] = [OPPONENT_COUNTS.indexOf(4), OPPONENT_COUNTS.indexOf(6)];
    const holes = values.slice();
    holes.fill(NaN, blockOffset(six, b), blockOffset(six, b + 1));
    holes[blockOffset(four, b)] = 100; // the narrow band at 4, which 5 must not read
    holes[blockOffset(four, wider)] = 2;
    holes[blockOffset(six, wider)] = 4;
    expect(multiwayValueAt(holes, { ...key, opponents: 5, band: narrow }, 0)).toBe(3);
  });
});

describe('countBracket', () => {
  it('finds the stored counts around a count', () => {
    expect(countBracket(2)).toEqual({ lower: 0, upper: 0, share: 0 });
    expect(countBracket(7)).toEqual({ lower: 3, upper: 4, share: 0.5 });
  });
});

describe('dealCards', () => {
  const flop = new FlopStrengths(flopFamilies()[900]!.cards);
  const draw = holdingDraw(band(order, 0, 0.5));

  it('deals no card twice, and seats the player where asked', () => {
    const random = seededRandom(4);
    for (let i = 0; i < 300; i++) {
      const dealt = dealCards(flop, draw(random), [draw, draw, draw, draw], random);
      if (!dealt) continue;
      const cards = [
        ...flop.cards,
        ...Array.from(dealt.holdings).flatMap((h) => HOLDINGS[h]!),
        dealt.turn,
        dealt.river,
      ];
      expect(new Set(cards).size).toBe(cards.length);
      const seated = seatDeal(flop, dealt, 2);
      expect(seated.scores[2]).toBe(flop.riverScoreOf(dealt.holdings[0]!, dealt.turn, dealt.river));
      expect(seated.scores[0]).toBe(flop.riverScoreOf(dealt.holdings[1]!, dealt.turn, dealt.river));
      expect(seated.scores[4]).toBe(flop.riverScoreOf(dealt.holdings[4]!, dealt.turn, dealt.river));
    }
  });

  it('gives up on a range too narrow for every opponent', () => {
    // The top 2% holds only aces, kings, queens and ace-king: not enough cards for 8 seats.
    const top = holdingDraw(band(order, 0, 0.02));
    const random = seededRandom(5);
    expect(dealCards(flop, draw(random), Array(8).fill(top), random)).toBeUndefined();
  });

  it('splits the all-in share among the best hands', () => {
    const shown = { strengths: new Uint8Array(9), scores: Int32Array.of(4, 9, 9), seed: 0 };
    expect(showdownShare(shown, 1)).toBe(0.5);
    expect(showdownShare(shown, 0)).toBe(0);
  });
});
