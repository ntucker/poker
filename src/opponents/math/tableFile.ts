/**
 * The file one hand's after-flop table ships in (`flop/<hand>.bin`), which `scripts/after-flop.ts`
 * writes and the app reads on demand. All numbers are little-endian:
 *
 * - bytes 0–1: the layout's version, `TABLE_FILE_VERSION` (uint16);
 * - bytes 2–15: the tables' fingerprint, in ASCII;
 * - bytes 16–17: the hand, as its index in `HANDS` (uint16);
 * - bytes 18–19: the unit of the values, in thousandths of a flop pot (uint16);
 * - then one int16 per value, in the order `AfterFlopTable.values` gives.
 *
 * The writer picks the smallest unit that fits the largest value, so values keep 0.001 pot while
 * they stay within ±32.767 pots and lose precision only past that.
 */
import { handIndex, handKey, handOfKey, HANDS } from '../../hands/cards';
import { FINGERPRINT_LENGTH, TABLE_GAMES, type AfterFlopTable } from './afterFlop';

/** Raise this with any change to the layout above: files in an older layout then fail to load. */
export const TABLE_FILE_VERSION = 1;

const FINGERPRINT_AT = 2;
const HAND_AT = FINGERPRINT_AT + FINGERPRINT_LENGTH;
const UNIT_AT = HAND_AT + 2;
const HEADER_BYTES = UNIT_AT + 2;
const VALUE_COUNT = HANDS.length * TABLE_GAMES;
const INT16_MAX = 0x7fff;

/** One hand's table (`hand` is its key) as the bytes of its file. */
export function encodeTable({
  fingerprint,
  hand,
  values,
}: Omit<AfterFlopTable, 'values'> & { readonly values: ArrayLike<number> }): Uint8Array {
  if (fingerprint.length !== FINGERPRINT_LENGTH) throw new Error(`bad fingerprint ${fingerprint}`);
  if (values.length !== VALUE_COUNT) throw new Error(`${values.length} values, not ${VALUE_COUNT}`);
  const unit = int16Unit(values, hand);
  const bytes = new Uint8Array(HEADER_BYTES + 2 * VALUE_COUNT);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, TABLE_FILE_VERSION, true);
  for (let i = 0; i < FINGERPRINT_LENGTH; i++) {
    bytes[FINGERPRINT_AT + i] = fingerprint.charCodeAt(i);
  }
  view.setUint16(HAND_AT, handIndex(handOfKey(hand)), true);
  view.setUint16(UNIT_AT, unit, true);
  for (let i = 0; i < values.length; i++) {
    view.setInt16(HEADER_BYTES + 2 * i, Math.round((values[i]! * 1000) / unit), true);
  }
  return bytes;
}

/**
 * The smallest unit, in thousandths of a flop pot, that fits every one of `values` in an int16;
 * `what` names them in an error.
 */
export function int16Unit(values: ArrayLike<number>, what: string): number {
  let largest = 0;
  for (let i = 0; i < values.length; i++) largest = Math.max(largest, Math.abs(values[i]!));
  if (Number.isNaN(largest)) throw new Error(`${what}'s values include NaN`);
  const unit = Math.max(1, Math.ceil((largest * 1000) / INT16_MAX));
  if (unit > 0xffff) throw new Error(`${what}'s values reach ${largest} pots`);
  return unit;
}

/** The table in a file's bytes; throws when they are not a whole table file. */
export function decodeTable(bytes: Uint8Array): AfterFlopTable {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = HEADER_BYTES + 2 * VALUE_COUNT;
  const version = bytes.byteLength >= 2 ? view.getUint16(0, true) : undefined;
  if (version === undefined)
    throw new Error(`a table file has ${size} bytes, not ${bytes.byteLength}`);
  if (version !== TABLE_FILE_VERSION) {
    throw new Error(`a table file in layout ${version}, not ${TABLE_FILE_VERSION}: rerun scripts`);
  }
  if (bytes.byteLength !== size) {
    throw new Error(`a table file has ${size} bytes, not ${bytes.byteLength}`);
  }
  const fingerprint = String.fromCharCode(
    ...bytes.subarray(FINGERPRINT_AT, FINGERPRINT_AT + FINGERPRINT_LENGTH),
  );
  const hand = HANDS[view.getUint16(HAND_AT, true)];
  if (!hand) throw new Error('a table file names no hand');
  const unit = view.getUint16(UNIT_AT, true) / 1000;
  const values = new Float32Array(VALUE_COUNT);
  for (let i = 0; i < VALUE_COUNT; i++)
    values[i] = view.getInt16(HEADER_BYTES + 2 * i, true) * unit;
  return { fingerprint, hand: handKey(hand), values };
}
