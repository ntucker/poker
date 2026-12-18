/**
 * The file one hand's after-flop table ships in (`flop/<hand>.bin`), which `scripts/after-flop.ts`
 * writes and the app reads on demand. All numbers are little-endian:
 *
 * - bytes 0–13: the tables' fingerprint, in ASCII;
 * - bytes 14–15: the hand, as its index in `HANDS` (uint16);
 * - bytes 16–17: the unit of the values, in thousandths of a flop pot (uint16);
 * - then one int16 per value, in the order `AfterFlopTable.values` gives.
 *
 * The writer picks the smallest unit that fits the largest value, so values keep 0.001 pot while
 * they stay within ±32.767 pots and lose precision only past that. Raise `TABLE_FILE_VERSION`
 * with any change to this layout.
 */
import { handIndex, handKey, handOfKey, HANDS } from '../../hands/cards';
import { FINGERPRINT_LENGTH, TABLE_GAMES, type AfterFlopTable } from './afterFlop';

const HEADER_BYTES = FINGERPRINT_LENGTH + 4;
const VALUE_COUNT = HANDS.length * TABLE_GAMES;
const INT16_MAX = 0x7fff;

/** One hand's table (`hand` is its key) as the bytes of its file. */
export function encodeTable({ fingerprint, hand, values }: AfterFlopTable): Uint8Array {
  if (fingerprint.length !== FINGERPRINT_LENGTH) throw new Error(`bad fingerprint ${fingerprint}`);
  if (values.length !== VALUE_COUNT) throw new Error(`${values.length} values, not ${VALUE_COUNT}`);
  const largest = values.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  const unit = Math.max(1, Math.ceil((largest * 1000) / INT16_MAX));
  if (!(unit <= 0xffff)) throw new Error(`${hand}'s values reach ${largest} pots`);
  const bytes = new Uint8Array(HEADER_BYTES + 2 * VALUE_COUNT);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < FINGERPRINT_LENGTH; i++) bytes[i] = fingerprint.charCodeAt(i);
  view.setUint16(FINGERPRINT_LENGTH, handIndex(handOfKey(hand)), true);
  view.setUint16(FINGERPRINT_LENGTH + 2, unit, true);
  values.forEach((v, i) =>
    view.setInt16(HEADER_BYTES + 2 * i, Math.round((v * 1000) / unit), true),
  );
  return bytes;
}

/** The table in a file's bytes; throws when they are not a whole table file. */
export function decodeTable(bytes: Uint8Array): AfterFlopTable {
  const size = HEADER_BYTES + 2 * VALUE_COUNT;
  if (bytes.byteLength !== size) {
    throw new Error(`a table file has ${size} bytes, not ${bytes.byteLength}`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fingerprint = String.fromCharCode(...bytes.subarray(0, FINGERPRINT_LENGTH));
  const hand = HANDS[view.getUint16(FINGERPRINT_LENGTH, true)];
  if (!hand) throw new Error('a table file names no hand');
  const unit = view.getUint16(FINGERPRINT_LENGTH + 2, true) / 1000;
  const values = new Float64Array(VALUE_COUNT);
  for (let i = 0; i < VALUE_COUNT; i++)
    values[i] = view.getInt16(HEADER_BYTES + 2 * i, true) * unit;
  return { fingerprint, hand: handKey(hand), values };
}
