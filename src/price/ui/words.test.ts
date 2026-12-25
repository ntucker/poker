import { describe, expect, it } from '@jest/globals';

import { multipleText } from './words';

describe('multipleText', () => {
  it('writes a price precisely enough to tell the two sides of a break-even apart', () => {
    // 12 outs on the flop break even at 2.917.
    expect([multipleText(2.91), multipleText(2.92), multipleText(3), multipleText(4.5)]).toEqual([
      '2.91',
      '2.92',
      '3',
      '4.5',
    ]);
  });
});
