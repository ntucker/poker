/**
 * The file one hand's after-flop table ships in (`flop/<hand>.bin`), which `scripts/after-flop.ts`
 * writes and the app reads on demand. All numbers are little-endian:
 *
 * - bytes 0–1: the layout's version, `TABLE_FILE_VERSION` (uint16);
 * - bytes 2–15: the tables' fingerprint, in ASCII;
 * - bytes 16–17: the hand, as its index in `HANDS` (uint16);
 * - bytes 18–19: the unit of the heads-up values, in thousandths of a flop pot (uint16);
 * - bytes 20–21: the unit of the multiway values, the same way;
 * - then one int16 per heads-up value, in the order `AfterFlopTable.values` gives;
 * - then one int16 per multiway value, in the order `AfterFlopTable.multiway` gives, with
 *   −32,768 for a value that does not exist (a band too narrow for that many opponents).
 *
 * The writer picks the smallest unit that fits each part's largest value, so values keep 0.001
 * pot while they stay within ±32.767 pots and lose precision only past that.
 */
import { handIndex, handKey, handOfKey, HANDS } from '../../hands/cards';
import {
  FINGERPRINT_LENGTH,
  GAME_INPUTS,
  TABLE_GAMES,
  TRAINING_STARTS,
  type AfterFlopTable,
  type ReferenceProfile,
} from './afterFlop';
import { MULTIWAY_INPUTS, MULTIWAY_VALUES } from './multiwayTable';

/**
 * Every input of the per-hand tables: the game's, the profile whose ranges train the player's
 * policy, the training starts, the default hand order (as hand keys) those ranges are cut from,
 * and how the multiway values are laid out and dealt.
 */
export const flopTablesInputs = (order: readonly string[], profile: ReferenceProfile) => ({
  ...GAME_INPUTS,
  reference: profile,
  starts: TRAINING_STARTS,
  order,
  multiway: MULTIWAY_INPUTS,
});

/** Raise this with any change to the layout above: files in an older layout then fail to load. */
export const TABLE_FILE_VERSION = 2;

const FINGERPRINT_AT = 2;
const HAND_AT = FINGERPRINT_AT + FINGERPRINT_LENGTH;
const UNIT_AT = HAND_AT + 2;
const MULTIWAY_UNIT_AT = UNIT_AT + 2;
const HEADER_BYTES = MULTIWAY_UNIT_AT + 2;
const VALUE_COUNT = HANDS.length * TABLE_GAMES;
const MULTIWAY_AT = HEADER_BYTES + 2 * VALUE_COUNT;
const FILE_BYTES = MULTIWAY_AT + 2 * MULTIWAY_VALUES;
const INT16_MAX = 0x7fff;
/** Marks a multiway value that does not exist. */
const NONE = -0x8000;

/** A table to write: its values as any numbers, the multiway ones NaN where none exists. */
export type TableToWrite = Omit<AfterFlopTable, 'values' | 'multiway'> & {
  readonly values: ArrayLike<number>;
  readonly multiway: ArrayLike<number>;
};

/** One hand's table (`hand` is its key) as the bytes of its file. */
export function encodeTable({ fingerprint, hand, values, multiway }: TableToWrite): Uint8Array {
  if (fingerprint.length !== FINGERPRINT_LENGTH) throw new Error(`bad fingerprint ${fingerprint}`);
  if (values.length !== VALUE_COUNT) throw new Error(`${values.length} values, not ${VALUE_COUNT}`);
  if (multiway.length !== MULTIWAY_VALUES) {
    throw new Error(`${multiway.length} multiway values, not ${MULTIWAY_VALUES}`);
  }
  const bytes = new Uint8Array(FILE_BYTES);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, TABLE_FILE_VERSION, true);
  for (let i = 0; i < FINGERPRINT_LENGTH; i++) {
    bytes[FINGERPRINT_AT + i] = fingerprint.charCodeAt(i);
  }
  view.setUint16(HAND_AT, handIndex(handOfKey(hand)), true);
  writePart(view, UNIT_AT, HEADER_BYTES, values, `${hand}'s values`, false);
  writePart(view, MULTIWAY_UNIT_AT, MULTIWAY_AT, multiway, `${hand}'s multiway values`, true);
  return bytes;
}

/**
 * The smallest unit, in thousandths of a flop pot, that fits every one of `values` in an int16,
 * NaN left out; `name` names them in an error.
 */
export function int16Unit(values: ArrayLike<number>, name: string): number {
  let largest = 0;
  for (let i = 0; i < values.length; i++) {
    if (!Number.isNaN(values[i]!)) largest = Math.max(largest, Math.abs(values[i]!));
  }
  const unit = Math.max(1, Math.ceil((largest * 1000) / INT16_MAX));
  if (unit > 0xffff) throw new Error(`${name} reach ${largest} pots`);
  return unit;
}

/**
 * Writes `values` as int16 from byte `at`, in the smallest unit that fits, and the unit at
 * `unitAt`. NaN is written as `NONE` where `missing` allows it.
 */
function writePart(
  view: DataView,
  unitAt: number,
  at: number,
  values: ArrayLike<number>,
  name: string,
  missing: boolean,
) {
  for (let i = 0; i < values.length; i++) {
    if (Number.isNaN(values[i]!) && !missing) throw new Error(`${name} include NaN`);
  }
  const unit = int16Unit(values, name);
  view.setUint16(unitAt, unit, true);
  for (let i = 0; i < values.length; i++) {
    const value = values[i]!;
    view.setInt16(at + 2 * i, Number.isNaN(value) ? NONE : Math.round((value * 1000) / unit), true);
  }
}

/** The table in a file's bytes; throws when they are not a whole table file. */
export function decodeTable(bytes: Uint8Array): AfterFlopTable {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The version comes first, so a file in another layout says so rather than giving its size.
  if (bytes.byteLength >= 2 && view.getUint16(0, true) !== TABLE_FILE_VERSION) {
    const version = view.getUint16(0, true);
    throw new Error(`a table file in layout ${version}, not ${TABLE_FILE_VERSION}: rerun scripts`);
  }
  if (bytes.byteLength !== FILE_BYTES) {
    throw new Error(`a table file has ${FILE_BYTES} bytes, not ${bytes.byteLength}`);
  }
  const fingerprint = String.fromCharCode(
    ...bytes.subarray(FINGERPRINT_AT, FINGERPRINT_AT + FINGERPRINT_LENGTH),
  );
  const hand = HANDS[view.getUint16(HAND_AT, true)];
  if (!hand) throw new Error('a table file names no hand');
  return {
    fingerprint,
    hand: handKey(hand),
    values: readPart(view, handKey(hand), UNIT_AT, HEADER_BYTES, VALUE_COUNT),
    multiway: readPart(view, handKey(hand), MULTIWAY_UNIT_AT, MULTIWAY_AT, MULTIWAY_VALUES),
  };
}

/** `count` values from byte `at` in the unit at `unitAt`; `NONE` reads as NaN. */
function readPart(
  view: DataView,
  hand: string,
  unitAt: number,
  at: number,
  count: number,
): Float32Array {
  const unit = view.getUint16(unitAt, true) / 1000;
  // The writer's unit is at least 1; a 0 would read every value as 0.
  if (unit === 0) throw new Error(`${hand}'s table file has no unit`);
  const values = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const stored = view.getInt16(at + 2 * i, true);
    values[i] = stored === NONE ? NaN : stored * unit;
  }
  return values;
}
