import { describe, expect, it } from '@jest/globals';

import type { Hand } from '../hands/cards';
import { PLAYER_COUNTS } from '../players/players';
import { act, NEW_HAND, nextToAct, type HandState, type Move } from '../table/hand';
import { RAISE_SIZES } from '../table/size';
import type { Table } from '../table/table';
import { canSetInWalk, decidePreflop } from './decide';
import { walkInput } from './input';
import { handFromCode } from './rules';
import { tapInput } from './tap';

const MOVES: readonly Move[] = [
  { kind: 'fold' },
  { kind: 'call' },
  ...RAISE_SIZES.map((size): Move => ({ kind: 'raise', size })),
];

function play(table: Table, ...moves: Move[]): HandState {
  return moves.reduce((hand, move) => act(hand, table, move), NEW_HAND);
}

/** A repeatable stream of numbers in [0, 1), so a failing walk can be replayed. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
}

const QJs = handFromCode('QJs');

describe('the answer from the seat walk', () => {
  it('is the one tap’s input when the walk says the same', () => {
    const button: Table = { players: 9, dealer: 0 }; // seats 3 to 8 act before the player
    const walked = walkInput(QJs, button, play(button, { kind: 'call' }), { stack: 'deep' });
    const tapped = tapInput({ before: 'callers', callers: '1', stack: 'deep' }, QJs, button);
    expect(walked).toEqual(tapped);
  });

  it('updates as each seat is entered, before the player’s turn', () => {
    const button: Table = { players: 9, dealer: 0 };
    const situation = (...moves: Move[]) =>
      walkInput(QJs, button, play(button, ...moves), {})?.situation;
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
    const button: Table = { players: 9, dealer: 0 };
    const raised = play(button, { kind: 'raise', size: 'small' }, { kind: 'call' });
    const factors = decidePreflop(walkInput(handFromCode('55'), button, raised, {})!).factors;
    const settable = factors.filter(canSetInWalk).map((result) => result.factor.id);
    const fixed = factors.filter((result) => !canSetInWalk(result)).map((r) => r.factor.id);
    expect(settable).toEqual(expect.arrayContaining(['stack']));
    expect(fixed).toEqual(expect.arrayContaining(['size', 'callers']));
  });

  it('has none once the player has no choice left', () => {
    const button: Table = { players: 3, dealer: 0 }; // the player acts first
    expect(walkInput(QJs, button, play(button, { kind: 'fold' }), {})).toBeUndefined();
    expect(walkInput(undefined, button, NEW_HAND, {})).toBeUndefined();
  });

  it('can be answered at every point of any walk, at every table', () => {
    const next = seeded(7);
    const hands: Hand[] = ['AA', 'QJs', '55', '72o'].map(handFromCode);
    let answered = 0;
    for (const players of PLAYER_COUNTS) {
      for (let dealer = 0; dealer < players; dealer++) {
        const table: Table = { players, dealer };
        for (let walk = 0; walk < 40; walk++) {
          let hand = NEW_HAND;
          while (nextToAct(hand, table) !== undefined) {
            for (const cards of hands) {
              const input = walkInput(cards, table, hand, {});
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
