import { describe, expect, it } from '@jest/globals';

import { byteOrder, centreSquare, squareInput, writePlanes } from './pixels';

describe('centreSquare', () => {
  it('crops the long side evenly', () => {
    expect(centreSquare(1280, 720)).toEqual({ x: 280, y: 0, side: 720 });
    expect(centreSquare(720, 1280)).toEqual({ x: 0, y: 280, side: 720 });
  });
});

describe('writePlanes', () => {
  it('splits pixels into red, green and blue planes from 0 to 1', () => {
    const planes = new Float32Array(6);
    writePlanes(Uint8ClampedArray.from([255, 0, 51, 255, 0, 255, 102, 255]), planes);
    [1, 0, 0, 1, 0.2, 0.4].forEach((value, i) => expect(planes[i]).toBeCloseTo(value));
  });
});

describe('squareInput', () => {
  // A 4 by 2 frame with one padding byte per row: the centred square is columns 1 and 2.
  const row = (...pixels: number[][]) => [...pixels.flat(), 9];
  const bytes = Uint8Array.from([
    ...row([1, 1, 1, 1], [255, 0, 51, 0], [0, 102, 0, 0], [1, 1, 1, 1]),
    ...row([1, 1, 1, 1], [0, 0, 255, 0], [255, 255, 255, 0], [1, 1, 1, 1]),
  ]);
  const frame = { bytes, width: 4, height: 2, bytesPerRow: 17 };

  it('keeps the centred square, row by row, red, green and blue from 0 to 1', () => {
    const input = squareInput({ ...frame, order: 'rgba' }, 2);
    [1, 0, 0.2, 0, 0.4, 0, 0, 0, 1, 1, 1, 1].forEach((value, i) =>
      expect(input[i]).toBeCloseTo(value),
    );
  });

  it('reads blue first in BGRA frames', () => {
    const input = squareInput({ ...frame, order: 'bgra' }, 2);
    [0.2, 0, 1].forEach((value, i) => expect(input[i]).toBeCloseTo(value));
  });

  it('scales down by taking the nearest pixel', () => {
    const input = squareInput({ ...frame, order: 'rgba' }, 1);
    expect(Array.from(input)).toEqual([1, 1, 1]);
  });
});

describe('byteOrder', () => {
  it('finds red in four-byte RGB frames and refuses the rest', () => {
    expect(byteOrder('rgb-rgba-8-bit')).toBe('rgba');
    expect(byteOrder('rgb-bgra-8-bit')).toBe('bgra');
    expect(byteOrder('yuv-420-8-bit-full')).toBeUndefined();
  });
});
