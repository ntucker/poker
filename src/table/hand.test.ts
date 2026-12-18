import { describe, expect, it } from '@jest/globals';

import {
  act,
  currentStreet,
  handFrom,
  lastRaise,
  latestActions,
  legacyHandFrom,
  NEW_HAND,
  nextToAct,
  restChecks,
  restFold,
  seatsIn,
  turnOf,
  undo,
  walkOver,
  type HandState,
  type Move,
  type SeatAction,
} from './hand';
import type { Table } from './table';
import { play } from '../testing/play';

const FOLD: Move = { kind: 'fold' };
const CALL: Move = { kind: 'call' }; // a check when nothing is owed
const CALL_ALL_IN: Move = { kind: 'call', allIn: true };
const SMALL: Move = { kind: 'raise', size: 'small' }; // a bet after the flop
const ALL_IN: Move = { kind: 'raise', size: 'allIn' };

const two: Table = { players: 2, dealer: 0 }; // seat 0 is the dealer and small blind
const three: Table = { players: 3, dealer: 0 }; // before the flop 0, 1, 2; after it 1, 2, 0
const four: Table = { players: 4, dealer: 0 }; // before the flop 3, 0, 1, 2; after it 1, 2, 3, 0

/** The seats that acted on `street`, in order. */
const seats = (hand: HandState, street: keyof HandState['stages']) =>
  hand.stages[street]?.map((a) => a.seat);

/** Each seat's word as the table reads it now. */
const words = (hand: HandState, table: Table) =>
  Object.fromEntries([...latestActions(hand, table)].map(([seat, shown]) => [seat, shown.word]));

/** The hand with every seat calling (or checking) until the walk is over. */
function callDown(table: Table): HandState {
  let hand = NEW_HAND;
  while (!walkOver(hand, table)) hand = act(hand, table, CALL);
  return hand;
}

describe('a hand walked street by street', () => {
  it.each([2, 3, 9] as const)('goes to the river and ends there at %i players', (players) => {
    const table: Table = { players, dealer: 0 };
    const hand = callDown(table);
    for (const street of ['preflop', 'flop', 'turn', 'river'] as const) {
      expect(hand.stages[street]).toHaveLength(players);
    }
    expect(currentStreet(hand, table)).toBe('river');
    expect(nextToAct(hand, table)).toBeUndefined();
    // After the flop the seat after the dealer opens, and the dealer acts last.
    expect(seats(hand, 'flop')![0]).toBe(1);
    expect(seats(hand, 'flop')!.at(-1)).toBe(0);
  });

  it('plays check, check, bet, fold, call, and moves to the turn', () => {
    const limped = play(three, CALL, CALL, CALL);
    expect(currentStreet(limped, three)).toBe('flop');
    const bet = play(three, CALL, CALL, CALL, CALL, CALL, SMALL);
    expect(words(bet, three)).toEqual({ 1: 'check', 2: 'check', 0: 'bet' });
    // On the flop's first turn a raise is its bet; after the bet it is not.
    expect(turnOf(limped, three)).toEqual({ seat: 1, owes: false, mayRaise: true, opens: true });
    expect(turnOf(bet, three)).toEqual({ seat: 1, owes: true, mayRaise: true, opens: false });
    const called = act(act(bet, three, FOLD), three, CALL);
    expect(called.stages.flop).toEqual([
      { seat: 1, kind: 'call' },
      { seat: 2, kind: 'call' },
      { seat: 0, kind: 'raise', size: 'small' },
      { seat: 1, kind: 'fold' },
      { seat: 2, kind: 'call' },
    ]);
    expect(currentStreet(called, three)).toBe('turn');
    expect(nextToAct(called, three)).toBe(2); // seat 1 folded
    expect(seatsIn(called, three)).toEqual([0, 2]);
    // On the turn the fold still shows; the others have not acted there yet.
    expect(words(called, three)).toEqual({ 1: 'fold' });
  });

  it('reads a check-raise', () => {
    const hand = play(two, CALL, CALL, CALL, SMALL, { kind: 'raise' });
    expect(words(hand, two)).toEqual({ 1: 'raise', 0: 'bet' });
    expect(lastRaise(hand, two)).toEqual({ seat: 1, kind: 'raise' });
    expect(turnOf(hand, two)).toMatchObject({ seat: 0, owes: true, mayRaise: true });
    expect(currentStreet(act(hand, two, CALL), two)).toBe('turn');
  });

  it('shows a seat that folded before the flop as folded on the flop', () => {
    const hand = play(four, FOLD, CALL, CALL, CALL);
    expect(currentStreet(hand, four)).toBe('flop');
    expect(words(hand, four)).toEqual({ 3: 'fold' });
  });

  it('keeps a size only on a street’s first raise after the flop, besides all-in', () => {
    const hand = play(three, CALL, CALL, CALL, SMALL, { kind: 'raise', size: 'big' });
    expect(hand.stages.flop).toEqual([
      { seat: 1, kind: 'raise', size: 'small' },
      { seat: 2, kind: 'raise' },
    ]);
    expect(act(hand, three, ALL_IN).stages.flop!.at(-1)).toEqual({
      seat: 0,
      kind: 'raise',
      size: 'allIn',
    });
  });

  it('undoes across the flop', () => {
    const preflop = play(two, CALL, CALL);
    expect(currentStreet(preflop, two)).toBe('flop');
    const flop = act(preflop, two, CALL);
    expect(undo(flop)).toEqual(preflop);
    const back = undo(preflop);
    expect(back).toEqual(play(two, CALL));
    expect(currentStreet(back, two)).toBe('preflop');
    expect(nextToAct(back, two)).toBe(1);
    expect(undo(NEW_HAND)).toBe(NEW_HAND);
  });

  it('goes on recording the others after the player folds', () => {
    const hand = play(three, FOLD, CALL, CALL);
    expect(walkOver(hand, three)).toBe(false);
    expect(currentStreet(hand, three)).toBe('flop');
    expect(nextToAct(hand, three)).toBe(1);
  });
});

describe('all-in', () => {
  it('heads-up, an all-in bet on the flop is called or folded, and the call ends the walk', () => {
    const hand = play(two, CALL, CALL, ALL_IN);
    expect(turnOf(hand, two)).toMatchObject({ seat: 0, owes: true, mayRaise: false });
    const called = act(hand, two, CALL);
    expect(walkOver(called, two)).toBe(true);
    expect(currentStreet(called, two)).toBe('flop');
    expect(act(called, two, CALL)).toBe(called);
  });

  it('heads-up, a call all-in for exactly the bet ends betting: the player gets no more turns', () => {
    const hand = play(two, CALL, CALL, SMALL, CALL_ALL_IN);
    expect(hand.stages.flop!.at(-1)).toEqual({ seat: 0, kind: 'call', allIn: true });
    expect(walkOver(hand, two)).toBe(true);
    expect(nextToAct(hand, two)).toBeUndefined();
  });

  it('heads-up, a small blind calling all-in for the big blind runs the board out, no check asked', () => {
    const hand = play(two, CALL_ALL_IN);
    expect(walkOver(hand, two)).toBe(true);
    expect(currentStreet(hand, two)).toBe('preflop');
    expect(seats(hand, 'preflop')).toEqual([0]);
  });

  it('three-way, an all-in and a call with chips left plays the turn', () => {
    const hand = play(three, CALL, CALL, CALL, ALL_IN, CALL, CALL);
    expect(currentStreet(hand, three)).toBe('turn');
    expect(turnOf(hand, three)).toEqual({ seat: 2, owes: false, mayRaise: true, opens: true });
    // The all-in seat reads all-in on the turn too.
    expect(latestActions(hand, three).get(1)?.action).toEqual({
      seat: 1,
      kind: 'raise',
      size: 'allIn',
    });
  });

  it('still offers Raise after an all-in raise over a bet', () => {
    const hand = play(three, CALL, CALL, CALL, SMALL, ALL_IN);
    expect(turnOf(hand, three)).toMatchObject({ seat: 0, owes: true, mayRaise: true });
    expect(turnOf(act(hand, three, CALL), three)).toMatchObject({
      seat: 1,
      owes: true,
      mayRaise: true,
    });
  });

  it('gives a seat facing an all-in its turn when it is the only one left with chips', () => {
    const hand = play(three, CALL, CALL, CALL, ALL_IN, FOLD);
    expect(turnOf(hand, three)).toMatchObject({ seat: 0, owes: true, mayRaise: false });
  });
});

describe('Rest', () => {
  it('stops at the player, then at the street’s end', () => {
    const flop = play(four, CALL, CALL, CALL, CALL);
    const before = restFold(act(flop, four, CALL), four);
    expect(before.stages.flop).toHaveLength(3); // seats 1 to 3 check
    expect(nextToAct(before, four)).toBe(0);
    // The player called a bet and has no turn coming: Rest runs to the street’s end, no further.
    const called = play(four, CALL, CALL, CALL, CALL, CALL, CALL, SMALL, CALL);
    const rested = restFold(called, four);
    expect(rested.stages.flop!.slice(-2)).toEqual([
      { seat: 1, kind: 'fold' },
      { seat: 2, kind: 'fold' },
    ]);
    expect(currentStreet(rested, four)).toBe('turn');
    expect(rested.stages.turn).toBeUndefined();
  });

  it('after the player folds, runs to the street’s end, and ends the hand when one seat is left', () => {
    const folded = play(four, CALL, FOLD, CALL, CALL);
    const checked = restFold(folded, four);
    expect(checked.stages.flop).toEqual([
      { seat: 1, kind: 'call' },
      { seat: 2, kind: 'call' },
      { seat: 3, kind: 'call' },
    ]);
    expect(currentStreet(checked, four)).toBe('turn');
    const won = restFold(act(checked, four, SMALL), four);
    expect(seatsIn(won, four)).toEqual([1]);
    expect(walkOver(won, four)).toBe(true);
    expect(currentStreet(won, four)).toBe('turn');
  });
});

describe('a saved hand', () => {
  const roundTrip = (hand: HandState, table: Table) =>
    handFrom(JSON.parse(JSON.stringify(hand)), table);

  it('reloads mid-turn on any street', () => {
    const hand = play(three, CALL, CALL, CALL, CALL, SMALL);
    expect(roundTrip(hand, three)).toEqual(hand);
    expect(roundTrip(callDown(three), three)).toEqual(callDown(three));
  });

  it('reloads a free fold, which the first walk offered and the rules still take', () => {
    const freeFold = {
      stages: {
        preflop: [
          { seat: 0, kind: 'call' },
          { seat: 1, kind: 'fold' },
        ],
      },
    };
    expect(handFrom(freeFold, two)).toEqual(freeFold);
    expect(legacyHandFrom(freeFold, two)).toEqual(freeFold);
  });

  it('loads a log saved without a format that today’s rules refuse as ended, never reset', () => {
    // Heads-up, the player is all-in and seat 1 raises: the first walk allowed it.
    const overAllIn = {
      stages: {
        preflop: [
          { seat: 0, kind: 'raise', size: 'allIn' },
          { seat: 1, kind: 'raise', size: 'small' },
        ],
      },
    };
    expect(handFrom(overAllIn, two)).toBeUndefined();
    const ended = legacyHandFrom(overAllIn, two)!;
    expect(ended).toEqual({ ...overAllIn, ended: true });
    expect(walkOver(ended, two)).toBe(true);
    expect(latestActions(ended, two).get(1)?.word).toBe('raise');
    expect(undo(ended)).toBe(ended);
    // Saved again in today's format, it stays ended.
    expect(handFrom(JSON.parse(JSON.stringify(ended)), two)).toEqual(ended);
  });

  it('refuses moves the buttons don’t offer: a call all-in owing nothing, a bet with no size', () => {
    const flop = play(two, CALL, CALL);
    expect(act(flop, two, CALL_ALL_IN)).toBe(flop);
    expect(act(flop, two, { kind: 'raise' })).toBe(flop);
    expect(act(play(two, ALL_IN), two, SMALL)).toEqual(play(two, ALL_IN)); // no one to answer
    const saved = (flopAction: SeatAction) => ({
      stages: { preflop: flop.stages.preflop, flop: [flopAction] },
    });
    expect(handFrom(saved({ seat: 1, kind: 'call', allIn: true }), two)).toBeUndefined();
    expect(handFrom(saved({ seat: 1, kind: 'raise' }), two)).toBeUndefined();
    expect(handFrom(saved({ seat: 1, kind: 'raise', size: 'big' }), two)).toEqual(
      act(flop, two, { kind: 'raise', size: 'big' }),
    );
  });

  it('tells Rest check from Rest fold by what it does', () => {
    const flop = play(four, CALL, CALL, CALL, CALL); // seats 1 to 3 then the player
    expect(restChecks(flop, four)).toBe(true);
    expect(restChecks(act(flop, four, SMALL), four)).toBe(false);
    expect(restChecks(play(four), four)).toBe(false); // before the flop, seat 3 owes the blind
  });

  it('reloads a log where the player folded and the others went on', () => {
    // Seat 3 calls, the player folds, the small blind calls, the big blind checks.
    const log: SeatAction[] = [
      { seat: 3, kind: 'call' },
      { seat: 0, kind: 'fold' },
      { seat: 1, kind: 'call' },
      { seat: 2, kind: 'call' },
    ];
    const hand = handFrom({ stages: { preflop: log } }, four);
    expect(hand).toEqual({ stages: { preflop: log } });
    expect(nextToAct(hand!, four)).toBe(1);
  });

  it('is refused when a street has actions before the one before it is over, or after the walk', () => {
    const early = {
      stages: { preflop: [{ seat: 0, kind: 'call' }], flop: [{ seat: 1, kind: 'call' }] },
    };
    expect(handFrom(early, two)).toBeUndefined();
    const won = play(two, FOLD);
    const after = { stages: { ...won.stages, flop: [{ seat: 1, kind: 'call' }] } };
    expect(handFrom(after, two)).toBeUndefined();
    const notAList = { stages: { preflop: [], flop: 'x' } };
    expect(handFrom(notAList, two)).toBeUndefined();
    const badAllIn = { stages: { preflop: [{ seat: 0, kind: 'fold', allIn: true }] } };
    expect(handFrom(badAllIn, two)).toBeUndefined();
  });
});
