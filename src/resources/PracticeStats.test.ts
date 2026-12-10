import { describe, expect, it } from '@jest/globals';

import { PracticeStats, withAnswer } from './PracticeStats';

describe('practice record', () => {
  it('counts answers, misses by kind and the best streak', () => {
    let stats = { id: 'hands' as const, answered: 0, correct: 0, bestStreak: 0, kinds: {} };
    stats = withAnswer(stats, { kind: 'low-pair', correct: true, streak: 1 });
    stats = withAnswer(stats, { kind: 'low-pair', correct: false, streak: 0 });
    stats = withAnswer(stats, { kind: 'weak-ace', correct: false, streak: 0 });
    stats = withAnswer(stats, { kind: 'weak-ace', correct: false, streak: 0 });
    expect(stats).toMatchObject({ answered: 4, correct: 1, bestStreak: 1 });
    const entity = PracticeStats.fromJS(stats);
    expect(entity.mostMissed.map((m) => m.id)).toEqual(['weak-ace', 'low-pair']);
  });
});
