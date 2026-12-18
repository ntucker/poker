import { describe, expect, it } from '@jest/globals';

import { SMALL_BET_LINE, SMALL_BET_MOST_OF_POT } from './size';

describe('the small-bet line', () => {
  it('prints the share of the pot the rule splits at', () => {
    // Change both together: the buttons print the line the rule draws.
    expect([SMALL_BET_MOST_OF_POT, SMALL_BET_LINE]).toEqual([0.5, '½ pot']);
  });
});
