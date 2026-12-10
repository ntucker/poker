import { describe, expect, it } from '@jest/globals';

import { handOf } from '../cards';
import { PLAYABILITY_CREDIT, playability } from './playability';

describe('playability', () => {
  it('credits pairs, suited hands, and suited hands close enough for straights', () => {
    expect(playability(handOf('7', '7', false))).toBe(PLAYABILITY_CREDIT.pair);
    expect(playability(handOf('A', '2', true))).toBe(PLAYABILITY_CREDIT.suited);
    expect(playability(handOf('8', '7', true))).toBe(
      PLAYABILITY_CREDIT.suited + PLAYABILITY_CREDIT.suitedConnected,
    );
    expect(playability(handOf('9', '7', true))).toBe(
      PLAYABILITY_CREDIT.suited + PLAYABILITY_CREDIT.suitedConnected,
    );
    expect(playability(handOf('8', '7', false))).toBe(0);
  });
});
