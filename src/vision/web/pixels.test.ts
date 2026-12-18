import { describe, expect, it } from '@jest/globals';

import { centreSquare, planesOf } from './pixels';

describe('centreSquare', () => {
  it('crops the long side evenly', () => {
    expect(centreSquare(1280, 720)).toEqual({ x: 280, y: 0, side: 720 });
    expect(centreSquare(720, 1280)).toEqual({ x: 0, y: 280, side: 720 });
  });
});

describe('planesOf', () => {
  it('splits pixels into red, green and blue planes from 0 to 1', () => {
    const rgba = Uint8ClampedArray.from([255, 0, 51, 255, 0, 255, 102, 255]);
    const planes = Array.from(planesOf(rgba, 2));
    [1, 0, 0, 1, 0.2, 0.4].forEach((value, i) => expect(planes[i]).toBeCloseTo(value));
  });
});
