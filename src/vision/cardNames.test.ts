import { describe, expect, it } from '@jest/globals';

import { cardOfName } from './cardNames';

describe('cardOfName', () => {
  it('reads ten as 10 or T, in any case', () => {
    expect(cardOfName('10H')).toEqual({ rank: 'T', suit: 'h' });
    expect(cardOfName('Th')).toEqual({ rank: 'T', suit: 'h' });
    expect(cardOfName('as')).toEqual({ rank: 'A', suit: 's' });
    expect(cardOfName('2C')).toEqual({ rank: '2', suit: 'c' });
  });

  it('refuses a name that is not a card', () => {
    expect(() => cardOfName('joker')).toThrow(RangeError);
    expect(() => cardOfName('1H')).toThrow(RangeError);
    expect(() => cardOfName('AsKs')).toThrow(RangeError);
  });
});
