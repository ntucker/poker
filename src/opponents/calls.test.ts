import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { handIndex, handOf, HANDS } from '../hands/cards';
import {
  answerTo,
  answeringSeatOf,
  callValues,
  CALL_VALUES,
  positionAgainst,
  PRESENTED,
  presentedIndex,
  sharesAgainst,
  type CallSpot,
  type Presented,
} from './calls';
import { fingerprint } from './math/afterFlop';
import { callsInputs, calibrationInputs } from './math/calibration';
import { CALLS_FILE_VERSION, decodeCalls, encodeCalls } from './math/callsFile';
import { ALL_HANDS, DEFAULT_PROFILE } from './profile';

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
    // A changed input with the data left stale fails here: rerun scripts/opponents.ts.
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
    const unitless = bytes.slice();
    new DataView(unitless.buffer).setUint16(18, 0, true);
    expect(() => decodeCalls(unitless)).toThrow(/unit/);
  });

  it('reads back neighbouring ranges whose difference wraps past 16 bits', () => {
    const [first, second, third, ...rest] = calls.ranges;
    const apart = [first!.map(() => 30), second!.map(() => -30), third!.map(() => 0), ...rest];
    const back = decodeCalls(encodeCalls({ ...calls, ranges: apart }));
    expect(back.ranges.slice(0, 3).map((r) => [r[0], r[r.length - 1]])).toEqual([
      [30, 30],
      [-30, -30],
      [0, 0],
    ]);
  });

  it('prices AA above 72o against an open, all-in and deep', () => {
    for (const depth of [0, 1, 10, 32]) {
      const share = sharesAgainst(calls, OPEN, 'default', 'inPosition', depth);
      expect(share(ACES)).toBeGreaterThan(0.5);
      expect(share(SEVEN_TWO)).toBeLessThan(share(ACES));
    }
    expect(calls.ranges[0]!.length).toBe(HANDS.length * CALL_VALUES);
  });
});

describe('callValue', () => {
  const share = (depth: number) =>
    sharesAgainst(calls, OPEN, 'default', 'inPosition', depth)(SEVEN_TWO);
  const callValue = (hand: number, at: CallSpot) => callValues(calls, OPEN, 'default', at)(hand);
  const spot = (pot: number, owed: number, behind: number): CallSpot => ({
    pot,
    owed,
    behind,
    position: 'inPosition',
  });

  it('prices dead money through the pot when the depth in pots is the same', () => {
    // Raises to 12 with and without 6 blinds of earlier callers, stacks set so both leave
    // 4 pots behind: the same stored number, a different pot.
    const lean = callValue(SEVEN_TWO, spot(13.5, 12, 102));
    const fat = callValue(SEVEN_TWO, spot(19.5, 12, 126));
    expect(lean).toBeCloseTo(25.5 * share(4) - 12, 5);
    expect(fat).toBeCloseTo(31.5 * share(4) - 12, 5);
  });

  it('reads each spot at its own depth when the stacks are equal', () => {
    const lean = callValue(SEVEN_TWO, spot(13.5, 12, 88));
    const fat = callValue(SEVEN_TWO, spot(19.5, 12, 88));
    expect(lean).toBeCloseTo(25.5 * share(88 / 25.5) - 12, 5);
    expect(fat).toBeCloseTo(31.5 * share(88 / 31.5) - 12, 5);
  });

  it('prices an all-in call at the all-in share', () => {
    const allIn = callValue(ACES, spot(101.5, 100, 0));
    expect(allIn).toBeCloseTo(201.5 * share0(ACES) - 100, 5);
  });
});

describe('answerTo', () => {
  it('never re-raises when calling puts the seat all-in', () => {
    const allIn: CallSpot = { pot: 101.5, owed: 100, behind: 0, position: 'inPosition' };
    const answer = answerTo(DEFAULT_PROFILE, calls, OPEN, allIn, ALL_HANDS, false);
    const deep = answerTo(DEFAULT_PROFILE, calls, OPEN, { ...allIn, behind: 1 }, ALL_HANDS, true);
    expect(answer.raise.every((r) => r === 0)).toBe(true);
    expect(deep.raise.some((r) => r > 0)).toBe(true);
    HANDS.forEach((_, h) => expect(answer.call[h]! + answer.fold[h]!).toBeCloseTo(1, 12));
    expect(answer.call[ACES]).toBeGreaterThan(0);
  });

  it('re-raises an all-in open when deeper seats are still to act', () => {
    // Stacks 5, 100 and 100: the open is all-in for 5, so the small blind's call is priced with
    // nothing behind, yet it can raise the big blind.
    const short: CallSpot = { pot: 6.5, owed: 4.5, behind: 0, position: 'outOfPosition' };
    const answer = answerTo(DEFAULT_PROFILE, calls, OPEN, short, ALL_HANDS, true);
    expect(answer.raise.some((r) => r > 0)).toBe(true);
  });
});

const share0 = (hand: number) => sharesAgainst(calls, OPEN, 'default', 'inPosition', 0)(hand);

describe('seats at a table', () => {
  // 9 players in pre-flop acting order: seats 0 to 6, then the small blind (7) and big blind (8).
  it('puts the blinds first after the flop', () => {
    expect(positionAgainst(6, 2, 9)).toBe('inPosition');
    expect(positionAgainst(8, 2, 9)).toBe('outOfPosition');
    expect(positionAgainst(8, 7, 9)).toBe('inPosition');
    expect(positionAgainst(7, 0, 9)).toBe('outOfPosition');
    // Heads-up the small blind (seat 0) is the button.
    expect(positionAgainst(0, 1, 2)).toBe('inPosition');
    expect(positionAgainst(1, 0, 2)).toBe('outOfPosition');
  });

  it('names the kind of answering seat', () => {
    expect(answeringSeatOf(5, 2, 9, true, 'inPosition')).toBe('late');
    expect(answeringSeatOf(7, 2, 9, true, 'outOfPosition')).toBe('smallBlind');
    expect(answeringSeatOf(8, 2, 9, true, 'outOfPosition')).toBe('bigBlind');
    expect(answeringSeatOf(8, 7, 9, true, 'inPosition')).toBe('bigBlindAgainstSmallBlind');
    expect(answeringSeatOf(1, 4, 9, false, 'outOfPosition')).toBe('limper');
    expect(answeringSeatOf(1, 8, 9, false, 'inPosition')).toBe('limperInPosition');
    expect(answeringSeatOf(1, 0, 2, true, 'outOfPosition')).toBe('bigBlind');
  });
});
