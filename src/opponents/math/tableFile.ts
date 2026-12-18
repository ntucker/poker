/**
 * The file one hand's after-flop table ships in (`flop/<hand>.bin`), which `scripts/after-flop.ts`
 * writes and the app reads on demand. All numbers are little-endian:
 *
 * - bytes 0–13: the tables' fingerprint, in ASCII;
 * - bytes 14–15: the hand, as its index in `HANDS` (uint16);
 * - bytes 16–17: the unit of the values, in thousandths of a flop pot (uint16);
 * - then one int16 per value, in the order `AfterFlopTable.values` gives.
 *
 * `TABLE_FILE` in `afterFlop.ts` names this layout in the tables' fingerprint. The writer picks
 * the smallest unit that fits the largest value, so values keep 0.001 pot while they stay within
 * ±32.767 pots and lose precision only past that.
 */
import { handKey, HANDS } from '../../hands/cards';
import { TABLE_GAMES, type AfterFlopTable } from './afterFlop';

const FINGERPRINT_BYTES = 14;
const HEADER_BYTES = FINGERPRINT_BYTES + 4;
const VALUE_COUNT = HANDS.length * TABLE_GAMES;
const INT16_MAX = 0x7fff;

/** One hand's table as the bytes of its file; `values` are in pots. */
export function encodeTable(
  fingerprint: string,
  hand: number,
  values: ArrayLike<number>,
): Uint8Array {
  if (fingerprint.length !== FINGERPRINT_BYTES) throw new Error(`bad fingerprint ${fingerprint}`);
  if (values.length !== VALUE_COUNT) throw new Error(`${values.length} values, not ${VALUE_COUNT}`);
  let largest = 0;
  for (let i = 0; i < values.length; i++) largest = Math.max(largest, Math.abs(values[i]!));
  const unit = Math.max(1, Math.ceil((largest * 1000) / INT16_MAX));
  const bytes = new Uint8Array(HEADER_BYTES + 2 * VALUE_COUNT);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < FINGERPRINT_BYTES; i++) bytes[i] = fingerprint.charCodeAt(i);
  view.setUint16(FINGERPRINT_BYTES, hand, true);
  view.setUint16(FINGERPRINT_BYTES + 2, unit, true);
  for (let i = 0; i < values.length; i++) {
    view.setInt16(HEADER_BYTES + 2 * i, Math.round((values[i]! * 1000) / unit), true);
  }
  return bytes;
}

/** The table in a file's bytes; throws when they are not a whole table file. */
export function decodeTable(bytes: Uint8Array): AfterFlopTable {
  const size = HEADER_BYTES + 2 * VALUE_COUNT;
  if (bytes.byteLength !== size) {
    throw new Error(`a table file has ${size} bytes, not ${bytes.byteLength}`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fingerprint = String.fromCharCode(...bytes.subarray(0, FINGERPRINT_BYTES));
  const hand = HANDS[view.getUint16(FINGERPRINT_BYTES, true)];
  if (!hand) throw new Error('a table file names no hand');
  const unit = view.getUint16(FINGERPRINT_BYTES + 2, true) / 1000;
  const values = new Int16Array(VALUE_COUNT);
  for (let i = 0; i < VALUE_COUNT; i++) values[i] = view.getInt16(HEADER_BYTES + 2 * i, true);
  return { fingerprint, hand: handKey(hand), unit, values };
}
