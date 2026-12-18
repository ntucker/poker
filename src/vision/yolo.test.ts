import { describe, expect, it } from '@jest/globals';

import type { Card } from '../hands/cards';
import { cardsOfYolo } from './yolo';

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

describe('cardsOfYolo', () => {
  it('counts a card seen in two corners once', () => {
    const tensor = output(3, [
      [0.7, 0.1, 0.9],
      [0, 0, 0],
      [0, 0, 0],
    ]);
    expect(cardsOfYolo(tensor, CLASSES, 0.5)).toEqual([{ rank: 'A', suit: 's' }]);
  });

  it('keeps every card over the score and drops the rest', () => {
    const tensor = output(2, [
      [0.2, 0.3],
      [0.6, 0],
      [0, 0.55],
    ]);
    expect(cardsOfYolo(tensor, CLASSES, 0.5)).toEqual([
      { rank: '9', suit: 'h' },
      { rank: '6', suit: 'h' },
    ]);
  });

  it('refuses an output of the wrong shape', () => {
    expect(() => cardsOfYolo(new Float32Array(10), CLASSES, 0.5)).toThrow(RangeError);
  });
});
