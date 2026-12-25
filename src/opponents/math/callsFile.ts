/**
 * The file the calls table (`CallsTable`) ships in, `calls.bin`, which `scripts/calls.ts`
 * writes. All numbers are little-endian:
 *
 * - bytes 0–1: the layout's version, `CALLS_FILE_VERSION` (uint16);
 * - bytes 2–15: the fingerprint, in ASCII;
 * - bytes 16–17: how many distinct ranges the file holds (uint16);
 * - bytes 18–19: the unit of the values, in thousandths of a flop pot (uint16);
 * - one byte per entry of `PRESENTED`: the range it reads (`CallsTable.rangeOf`);
 * - then one int16 per value: for each range, `CALL_VALUES` per caller hand in `HANDS` order,
 *   stored as two planes, every value's low byte and then every value's high byte. Neighbouring
 *   values are close, so their high bytes repeat, which keeps the file under 300 KB compressed.
 */
import { HANDS } from '../../hands/cards';
import { CALL_VALUES, PRESENTED, type CallsTable } from '../calls';
import { FINGERPRINT_LENGTH } from './afterFlop';
import { int16Unit } from './tableFile';

/** Raise this with any change to the layout above: files in an older layout then fail to load. */
export const CALLS_FILE_VERSION = 1;

const FINGERPRINT_AT = 2;
const RANGES_AT = FINGERPRINT_AT + FINGERPRINT_LENGTH;
const UNIT_AT = RANGES_AT + 2;
const RANGE_OF_AT = UNIT_AT + 2;
const VALUES_AT = RANGE_OF_AT + PRESENTED.length;
const PER_RANGE = HANDS.length * CALL_VALUES;

/** A calls table as the bytes of its file. */
export function encodeCalls({ fingerprint, rangeOf, ranges }: CallsTable): Uint8Array {
  if (fingerprint.length !== FINGERPRINT_LENGTH) throw new Error(`bad fingerprint ${fingerprint}`);
  if (rangeOf.length !== PRESENTED.length) throw new Error('a range for each presented range');
  if (ranges.length > 0xff || ranges.some((r) => r.length !== PER_RANGE)) {
    throw new Error(`at most 255 ranges of ${PER_RANGE} values`);
  }
  const values = new Float32Array(ranges.length * PER_RANGE);
  ranges.forEach((range, r) => values.set(range, r * PER_RANGE));
  if (values.some(Number.isNaN)) throw new Error('calls include NaN');
  const unit = int16Unit(values, 'calls');
  const bytes = new Uint8Array(VALUES_AT + 2 * values.length);
  const view = new DataView(bytes.buffer);
  const high = VALUES_AT + values.length;
  view.setUint16(0, CALLS_FILE_VERSION, true);
  for (let i = 0; i < FINGERPRINT_LENGTH; i++)
    bytes[FINGERPRINT_AT + i] = fingerprint.charCodeAt(i);
  view.setUint16(RANGES_AT, ranges.length, true);
  view.setUint16(UNIT_AT, unit, true);
  bytes.set(rangeOf, RANGE_OF_AT);
  for (let i = 0; i < values.length; i++) {
    const value = Math.round((values[i]! * 1000) / unit);
    bytes[VALUES_AT + i] = value & 0xff;
    bytes[high + i] = (value >> 8) & 0xff;
  }
  return bytes;
}

/** The calls table in a file's bytes; throws when they are not a whole calls file. */
export function decodeCalls(bytes: Uint8Array): CallsTable {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < VALUES_AT)
    throw new Error(`a calls file of only ${bytes.byteLength} bytes`);
  const version = view.getUint16(0, true);
  if (version !== CALLS_FILE_VERSION) {
    throw new Error(`a calls file in layout ${version}, not ${CALLS_FILE_VERSION}: rerun scripts`);
  }
  const count = view.getUint16(RANGES_AT, true);
  const size = VALUES_AT + 2 * count * PER_RANGE;
  if (bytes.byteLength !== size) {
    throw new Error(`a calls file with ${count} ranges has ${size} bytes, not ${bytes.byteLength}`);
  }
  const rangeOf = Array.from(bytes.subarray(RANGE_OF_AT, VALUES_AT));
  if (rangeOf.some((r) => r >= count)) throw new Error('a calls file names a range it lacks');
  const unit = view.getUint16(UNIT_AT, true) / 1000;
  if (unit === 0) throw new Error('a calls file with no unit');
  const high = VALUES_AT + count * PER_RANGE;
  const ranges = Array.from({ length: count }, (_, r) => {
    const values = new Float32Array(PER_RANGE);
    const at = r * PER_RANGE;
    for (let i = 0; i < PER_RANGE; i++) {
      // The two bytes back into a signed 16-bit number.
      values[i] = (((bytes[high + at + i]! << 24) >> 16) | bytes[VALUES_AT + at + i]!) * unit;
    }
    return values;
  });
  const fingerprint = String.fromCharCode(
    ...bytes.subarray(FINGERPRINT_AT, FINGERPRINT_AT + FINGERPRINT_LENGTH),
  );
  return { fingerprint, rangeOf, ranges };
}
