import { describe, expect, it } from '@jest/globals';

import { HANDS } from '../../hands/cards';
import { TABLE_GAMES } from './afterFlop';
import { MULTIWAY_VALUES } from './multiwayTable';
import { decodeTable, encodeTable, TABLE_FILE_VERSION } from './tableFile';

const COUNT = HANDS.length * TABLE_GAMES;
const NO_MULTIWAY: ArrayLike<number> = new Float64Array(MULTIWAY_VALUES);
const file = (values: ArrayLike<number>, multiway = NO_MULTIWAY, hand = 'T9s') =>
  encodeTable({ fingerprint: '0123456789abcd', hand, values, multiway });
const roundTrip = (values: ArrayLike<number>, multiway?: ArrayLike<number>) =>
  decodeTable(file(values, multiway));

/** A file for AA whose values are all 0. */
const aceFile = () => file(new Float64Array(COUNT), NO_MULTIWAY, 'AA');

describe('table files', () => {
  it('keeps values to 0.001 pot and names the fingerprint and hand', () => {
    const values = Float64Array.from({ length: COUNT }, (_, i) => ((i % 2001) - 1000) / 77);
    const table = roundTrip(values);
    expect(table.fingerprint).toBe('0123456789abcd');
    expect(table.hand).toBe('T9s');
    table.values.forEach((v, i) => expect(Math.abs(v - values[i]!)).toBeLessThanOrEqual(0.0005));
  });

  it('coarsens the unit only as far as the largest value needs', () => {
    // 70.5 pots needs a unit of 0.003 pot to fit an int16.
    const values = Float64Array.from({ length: COUNT }, (_, i) => (i === 7 ? -70.5 : i / COUNT));
    const bytes = file(values);
    expect(new DataView(bytes.buffer).getUint16(18, true)).toBe(3);
    const table = decodeTable(bytes);
    expect(table.values[7]).toBeCloseTo(-70.5, 2);
    table.values.forEach((v, i) => expect(Math.abs(v - values[i]!)).toBeLessThanOrEqual(0.0015));
  });

  it('keeps multiway values in their own unit, and a missing one as NaN', () => {
    const multiway = Float64Array.from({ length: MULTIWAY_VALUES }, (_, i) =>
      i === 5 ? NaN : i === 9 ? 140 : (i % 300) / 100,
    );
    const bytes = file(new Float64Array(COUNT), multiway);
    expect(new DataView(bytes.buffer).getUint16(20, true)).toBe(5);
    const table = decodeTable(bytes);
    expect(table.multiway[5]).toBeNaN();
    expect(table.multiway[9]).toBeCloseTo(140, 2);
    table.multiway.forEach((v, i) => {
      if (i !== 5) expect(Math.abs(v - multiway[i]!)).toBeLessThanOrEqual(0.0025);
    });
  });

  it('refuses heads-up values that are not numbers', () => {
    const values = new Float64Array(COUNT);
    values[3] = NaN;
    expect(() => roundTrip(values)).toThrow("T9s's values include NaN");
  });

  it('refuses values too large for any unit', () => {
    const values = new Float64Array(COUNT);
    values[3] = 3e6;
    expect(() => roundTrip(values)).toThrow("T9s's values reach 3000000 pots");
  });

  it('refuses a file that is cut short', () => {
    const bytes = aceFile();
    expect(() => decodeTable(bytes.subarray(0, -2))).toThrow('bytes');
    expect(() => decodeTable(bytes.subarray(0, 1))).toThrow('bytes');
  });

  it('refuses a file in another layout', () => {
    const bytes = aceFile();
    bytes[0] = TABLE_FILE_VERSION + 1;
    expect(() => decodeTable(bytes)).toThrow('layout');
  });

  it('refuses a file whose unit is 0', () => {
    const bytes = aceFile();
    bytes.fill(0, 18, 20); // the unit, as the header comment in tableFile.ts lays out
    expect(() => decodeTable(bytes)).toThrow("AA's table file has no unit");
  });
});
