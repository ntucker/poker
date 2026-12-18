import { describe, expect, it } from '@jest/globals';

import { SMALL_BET_LINE } from './size';

describe('the small-bet line', () => {
  it('names the share of the pot the rule splits at as a fraction', () => {
    expect(SMALL_BET_LINE).toBe('½ pot');
  });
});
