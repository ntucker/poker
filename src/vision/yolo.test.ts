import { describe, expect, it } from '@jest/globals';

import type { Card } from '../hands/cards';
import { sightingsOfYolo } from './yolo';

const CLASSES: Card[] = [
  { rank: 'A', suit: 's' },
  { rank: '9', suit: 'h' },
  { rank: '6', suit: 'h' },
];

/** An output tensor with `boxes` candidates and each class's scores. */
function output(boxes: number, scores: number[][]): Float32Array {
  const rows = [...Array.from({ length: 4 }, () => Array(boxes).fill(10)), ...scores];
  return Float32Array.from(rows.flat());
}

describe('sightingsOfYolo', () => {
  it('counts a card seen in two corners once, at its best score', () => {
    const tensor = output(3, [
      [0.7, 0.1, 0.9],
      [0, 0, 0],
      [0, 0, 0],
    ]);
    expect(sightingsOfYolo(tensor, CLASSES, 0.5)).toEqual([
      { card: { rank: 'A', suit: 's' }, score: expect.closeTo(0.9, 5) },
    ]);
  });

  it('keeps every card over the score and drops the rest', () => {
    const tensor = output(2, [
      [0.2, 0.3],
      [0.6, 0],
      [0, 0.55],
    ]);
    expect(sightingsOfYolo(tensor, CLASSES, 0.5).map((s) => s.card)).toEqual([
      { rank: '9', suit: 'h' },
      { rank: '6', suit: 'h' },
    ]);
  });

  it('refuses an output of the wrong shape', () => {
    expect(() => sightingsOfYolo(new Float32Array(10), CLASSES, 0.5)).toThrow(RangeError);
  });
});
