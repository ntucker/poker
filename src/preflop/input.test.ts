import { describe, expect, it } from '@jest/globals';

import type { Hand } from '../hands/cards';
import { PLAYER_COUNTS } from '../players/players';
import { act, NEW_HAND, nextToAct, type Move } from '../table/hand';
import { RAISE_SIZES } from '../table/size';
import { NO_TRAITS, type JudgedTable } from '../opponents/traits';
import { canSetFactor, decidePreflop } from './decide';
import { walkInput } from './input';
import { handFromCode } from './rules';
import { tapInput } from './tap';
import { play } from '../testing/play';
import { seededRandom } from '../hands/math/simulate';

const MOVES: readonly Move[] = [
  { kind: 'fold' },
  { kind: 'call' },
  ...RAISE_SIZES.map((size): Move => ({ kind: 'raise', size })),
];

const QJs = handFromCode('QJs');

describe('the answer from the seat walk', () => {
  it('is the one tap’s input when the walk says the same', () => {
    const button: JudgedTable = { players: 9, dealer: 0, traits: NO_TRAITS }; // seats 3 to 8 act before the player
    const walked = walkInput(
      QJs,
      { ...button, hand: play(button, { kind: 'call' }) },
      { stack: 'deep' },
    );
    const tapped = tapInput({ before: 'callers', callers: '1', stack: 'deep' }, QJs, button);
    expect(walked).toEqual(tapped);
  });

  it('updates as each seat is entered, before the player’s turn', () => {
    const button: JudgedTable = { players: 9, dealer: 0, traits: NO_TRAITS };
    const situation = (...moves: Move[]) =>
      walkInput(QJs, { ...button, hand: play(button, ...moves) }, {})?.situation;
    expect(situation()).toEqual({ kind: 'unopened', heroIn: 'nothing' });
    expect(situation({ kind: 'raise', size: 'small' }, { kind: 'call' })).toEqual({
      kind: 'raise',
      heroIn: 'nothing',
      size: 'small',
      callers: 1,
      raiser: 3,
    });
  });

  it('lets a tap set only what the walk doesn’t say', () => {
    const button: JudgedTable = { players: 9, dealer: 0, traits: NO_TRAITS };
    const raised = play(button, { kind: 'raise', size: 'small' }, { kind: 'call' });
    const input = walkInput(handFromCode('55'), { ...button, hand: raised }, {})!;
    const canSet = canSetFactor(input, 'walk');
    const { factors } = decidePreflop(input);
    const settable = factors.filter(canSet).map((result) => result.factor.id);
    const fixed = factors.filter((result) => !canSet(result)).map((r) => r.factor.id);
    expect(settable).toEqual(['stack', 'raises']);
    expect(fixed).toEqual(expect.arrayContaining(['size', 'callers']));
  });

  it('has none once the player has no choice left', () => {
    const button: JudgedTable = { players: 3, dealer: 0, traits: NO_TRAITS }; // the player acts first
    expect(walkInput(QJs, { ...button, hand: play(button, { kind: 'fold' }) }, {})).toBeUndefined();
    expect(walkInput(undefined, { ...button, hand: NEW_HAND }, {})).toBeUndefined();
  });

  it('can be answered at every point of any walk, at every table', () => {
    const next = seededRandom(7, 'walk');
    const hands: Hand[] = ['AA', 'QJs', '55', '72o'].map(handFromCode);
    let answered = 0;
    for (const players of PLAYER_COUNTS) {
      for (let dealer = 0; dealer < players; dealer++) {
        const table: JudgedTable = { players, dealer, traits: NO_TRAITS };
        for (let walk = 0; walk < 40; walk++) {
          let hand = NEW_HAND;
          while (nextToAct(hand, table) !== undefined) {
            for (const cards of hands) {
              const input = walkInput(cards, { ...table, hand }, {});
              if (!input) continue;
              expect(() => decidePreflop(input)).not.toThrow();
              answered++;
            }
            hand = act(hand, table, MOVES[Math.floor(next() * MOVES.length)]!);
          }
        }
      }
    }
    expect(answered).toBeGreaterThan(1000);
  });
});
