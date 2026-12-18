import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { handIndex, handOf, HANDS } from '../hands/cards';
import {
  callValue,
  CALL_VALUES,
  PRESENTED,
  presentedIndex,
  shareAgainst,
  type CallSpot,
  type Presented,
} from './calls';
import { fingerprint } from './math/afterFlop';
import { callsInputs, calibrationInputs } from './math/calibration';
import { CALLS_FILE_VERSION, decodeCalls, encodeCalls } from './math/callsFile';
import { DEFAULT_PROFILE } from './profile';

const read = <T>(file: string) =>
  JSON.parse(readFileSync(join(__dirname, 'math', file), 'utf8')) as T;
const bytes = new Uint8Array(readFileSync(join(__dirname, 'math', 'calls.bin')));
const calls = decodeCalls(bytes);
const calibration = read<{ fingerprint: string }>('calibration.json');

const OPEN: Presented = { action: 'open', behind: 8 };
const ACES = handIndex(handOf('A', 'A', false));
const SEVEN_TWO = handIndex(handOf('7', '2', false));

describe('generated calls data', () => {
  it('was made from the inputs in the code', () => {
    // A changed input with the data left stale fails here: rerun scripts/calibrate.ts,
    // scripts/calls.ts and scripts/after-flop.ts.
    const orders = read<{ fingerprint: string }>('orders.json');
    expect(calibration.fingerprint).toBe(fingerprint(calibrationInputs(orders.fingerprint)));
    expect(calls.fingerprint).toBe(
      fingerprint(callsInputs(calibration.fingerprint, DEFAULT_PROFILE)),
    );
  });

  it('holds a range for every presented range, and every opens the same while not positional', () => {
    expect(calls.rangeOf).toHaveLength(PRESENTED.length);
    const opens = PRESENTED.filter((p) => p.action === 'open').map(presentedIndex);
    expect(new Set(opens.map((i) => calls.rangeOf[i]))).toEqual(new Set([0]));
  });

  it('reads back exactly as written', () => {
    expect(encodeCalls(calls)).toEqual(bytes);
  });

  it('refuses a file in another layout or of another length', () => {
    const old = bytes.slice();
    new DataView(old.buffer).setUint16(0, CALLS_FILE_VERSION + 1, true);
    expect(() => decodeCalls(old)).toThrow(/layout/);
    expect(() => decodeCalls(bytes.subarray(0, bytes.length - 2))).toThrow(/bytes/);
  });

  it('prices AA above 72o against an open, all-in and deep', () => {
    for (const depth of [0, 1, 10, 32]) {
      const share = (hand: number) =>
        shareAgainst(calls, OPEN, hand, 'default', 'inPosition', depth);
      expect(share(ACES)).toBeGreaterThan(0.5);
      expect(share(SEVEN_TWO)).toBeLessThan(share(ACES));
    }
    expect(calls.ranges[0]!.length).toBe(HANDS.length * CALL_VALUES);
  });
});

describe('callValue', () => {
  const share = (depth: number) =>
    shareAgainst(calls, OPEN, SEVEN_TWO, 'default', 'inPosition', depth);
  const spot = (pot: number, owed: number, behind: number): CallSpot => ({
    pot,
    owed,
    behind,
    position: 'inPosition',
  });

  it('prices dead money through the pot when the depth in pots is the same', () => {
    // Raises to 12 with and without 6 blinds of earlier callers, stacks set so both leave
    // 4 pots behind: the same stored number, a different pot.
    const lean = callValue(calls, OPEN, SEVEN_TWO, 'default', spot(13.5, 12, 102));
    const fat = callValue(calls, OPEN, SEVEN_TWO, 'default', spot(19.5, 12, 126));
    expect(lean).toBeCloseTo(25.5 * share(4) - 12, 5);
    expect(fat).toBeCloseTo(31.5 * share(4) - 12, 5);
  });

  it('reads each spot at its own depth when the stacks are equal', () => {
    const lean = callValue(calls, OPEN, SEVEN_TWO, 'default', spot(13.5, 12, 88));
    const fat = callValue(calls, OPEN, SEVEN_TWO, 'default', spot(19.5, 12, 88));
    expect(lean).toBeCloseTo(25.5 * share(88 / 25.5) - 12, 5);
    expect(fat).toBeCloseTo(31.5 * share(88 / 31.5) - 12, 5);
  });

  it('prices an all-in call at the all-in share', () => {
    const allIn = callValue(calls, OPEN, ACES, 'default', spot(101.5, 100, 0));
    expect(allIn).toBeCloseTo(201.5 * share0(ACES) - 100, 5);
  });
});

const share0 = (hand: number) => shareAgainst(calls, OPEN, hand, 'default', 'inPosition', 0);
