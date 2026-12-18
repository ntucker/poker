import { describe, expect, it } from '@jest/globals';

import { handKey, HANDS } from '../../hands/cards';
import { TABLE_GAMES } from './afterFlop';
import { decodeTable, encodeTable } from './tableFile';

const COUNT = HANDS.length * TABLE_GAMES;
const pots = (table: { unit: number; values: Int16Array }) =>
  Array.from(table.values, (v) => v * table.unit);

describe('table files', () => {
  it('keeps values to 0.001 pot and names the fingerprint and hand', () => {
    const values = Array.from({ length: COUNT }, (_, i) => ((i % 2001) - 1000) / 77);
    const table = decodeTable(encodeTable('0123456789abcd', 5, values));
    expect(table.fingerprint).toBe('0123456789abcd');
    expect(table.hand).toBe(handKey(HANDS[5]!));
    expect(table.unit).toBe(0.001);
    pots(table).forEach((v, i) => expect(Math.abs(v - values[i]!)).toBeLessThanOrEqual(0.0005));
  });

  it('coarsens the unit only as far as the largest value needs', () => {
    const values = Array.from({ length: COUNT }, (_, i) => (i === 7 ? -70.5 : i / COUNT));
    const table = decodeTable(encodeTable('0123456789abcd', 0, values));
    expect(table.unit).toBe(0.003);
    expect(pots(table)[7]).toBeCloseTo(-70.5, 2);
    pots(table).forEach((v, i) => expect(Math.abs(v - values[i]!)).toBeLessThanOrEqual(0.0015));
  });

  it('refuses a file that is cut short', () => {
    const bytes = encodeTable('0123456789abcd', 0, new Float64Array(COUNT));
    expect(() => decodeTable(bytes.subarray(2))).toThrow('bytes');
  });
});
