import { describe, expect, it } from '@jest/globals';

import type { Card } from '../hands/cards';
import { cardsOfYolo } from './yolo';

const CLASSES: Card[] = [
  { rank: 'A', suit: 's' },
  { rank: '9', suit: 'h' },
  { rank: '6', suit: 'h' },
];

/** One candidate box: its centre x (all boxes are 10 square at y 50) and a score per class. */
type Box = [x: number, scores: number[]];

/** An output tensor holding `boxes`, laid out as the model writes it. */
function output(...boxes: Box[]): Float32Array {
  const rows = [
    boxes.map(([x]) => x),
    boxes.map(() => 50),
    boxes.map(() => 10),
    boxes.map(() => 10),
    ...CLASSES.map((_, c) => boxes.map(([, scores]) => scores[c]!)),
  ];
  return Float32Array.from(rows.flat());
}

describe('cardsOfYolo', () => {
  it('counts a card seen in two corners once', () => {
    const tensor = output([10, [0.7, 0, 0]], [100, [0.1, 0, 0]], [200, [0.9, 0, 0]]);
    expect(cardsOfYolo(tensor, CLASSES, 0.5)).toEqual([{ rank: 'A', suit: 's' }]);
  });

  it('keeps every card over the score and drops the rest', () => {
    const tensor = output([10, [0.2, 0.6, 0]], [100, [0.3, 0, 0.55]]);
    expect(cardsOfYolo(tensor, CLASSES, 0.5)).toEqual([
      { rank: '9', suit: 'h' },
      { rank: '6', suit: 'h' },
    ]);
  });

  it('reads a corner that scores as two cards as its best one', () => {
    const tensor = output([10, [0, 0.6, 0.8]]);
    expect(cardsOfYolo(tensor, CLASSES, 0.5)).toEqual([{ rank: '6', suit: 'h' }]);
  });

  it('keeps only the best of boxes on the same spot', () => {
    const tensor = output([10, [0, 0.9, 0]], [11, [0, 0, 0.7]]);
    expect(cardsOfYolo(tensor, CLASSES, 0.5)).toEqual([{ rank: '9', suit: 'h' }]);
  });

  it('counts boxes that overlap less than half as separate corners', () => {
    // 10 wide, 4 apart: they share 60 of 140 square units, under half.
    const tensor = output([10, [0, 0.9, 0]], [14, [0, 0, 0.7]]);
    expect(cardsOfYolo(tensor, CLASSES, 0.5)).toEqual([
      { rank: '9', suit: 'h' },
      { rank: '6', suit: 'h' },
    ]);
  });

  it('ignores boxes with no area', () => {
    const tensor = output([10, [0, 0.9, 0]]);
    tensor[2] = 0;
    expect(cardsOfYolo(tensor, CLASSES, 0.5)).toEqual([]);
  });

  it('ignores boxes with an unreadable size', () => {
    const tensor = output([10, [0, 0.9, 0]]);
    tensor[3] = NaN;
    expect(cardsOfYolo(tensor, CLASSES, 0.5)).toEqual([]);
  });

  it('refuses an output of the wrong shape', () => {
    expect(() => cardsOfYolo(new Float32Array(10), CLASSES, 0.5)).toThrow(RangeError);
  });
});
