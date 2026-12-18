import { describe, expect, it } from '@jest/globals';

import { HANDS } from '../../hands/cards';
import { TABLE_GAMES } from './afterFlop';
import { decodeTable, encodeTable, TABLE_FILE_VERSION } from './tableFile';

const COUNT = HANDS.length * TABLE_GAMES;
const roundTrip = (values: Float64Array) =>
  decodeTable(encodeTable({ fingerprint: '0123456789abcd', hand: 'T9s', values }));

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
    const bytes = encodeTable({ fingerprint: '0123456789abcd', hand: 'T9s', values });
    expect(new DataView(bytes.buffer).getUint16(18, true)).toBe(3);
    const table = decodeTable(bytes);
    expect(table.values[7]).toBeCloseTo(-70.5, 2);
    table.values.forEach((v, i) => expect(Math.abs(v - values[i]!)).toBeLessThanOrEqual(0.0015));
  });

  it('refuses values that are not numbers', () => {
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
    const bytes = encodeTable({
      fingerprint: '0123456789abcd',
      hand: 'AA',
      values: new Float64Array(COUNT),
    });
    expect(() => decodeTable(bytes.subarray(0, -2))).toThrow('bytes');
    expect(() => decodeTable(bytes.subarray(0, 1))).toThrow('bytes');
  });

  it('refuses a file in another layout', () => {
    const bytes = encodeTable({
      fingerprint: '0123456789abcd',
      hand: 'AA',
      values: new Float64Array(COUNT),
    });
    bytes[0] = TABLE_FILE_VERSION + 1;
    expect(() => decodeTable(bytes)).toThrow('layout');
  });

  it('refuses a file whose unit is 0', () => {
    const bytes = encodeTable({
      fingerprint: '0123456789abcd',
      hand: 'AA',
      values: new Float64Array(COUNT),
    });
    bytes.fill(0, 18, 20);
    expect(() => decodeTable(bytes)).toThrow("AA's table file has no unit");
  });
});
