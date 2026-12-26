import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { handOfKey, HANDS } from '../hands/cards';
import { HAND_OF_HOLDING } from '../hands/holdings';
import orders from './math/orders.json';
import {
  ANSWERING_SEATS,
  answeringSpot,
  continuesAgainst,
  OPEN_SIZES,
  PRESENTED_STACK,
  type AnsweringSeat,
} from './calls';
import { decodeCalls } from './math/callsFile';
import {
  ALL_HANDS,
  answerChances,
  continueChances,
  DEFAULT_PROFILE,
  LEVELS,
  openChances,
  perHolding,
  raisesSetting,
  shareOfHands,
  topOfOrder,
  type Chances,
  type Profile,
} from './profile';
import { Range, topShare } from './range';

const calls = decodeCalls(readFileSync(join(__dirname, 'math', 'calls.bin')));
const SIZES = [...OPEN_SIZES, PRESENTED_STACK];
const SEATS = Object.values(ANSWERING_SEATS) as AnsweringSeat[];

/** Each hand's chance of continuing against a default open to `size`. */
function continuesAt(profile: Profile, seat: AnsweringSeat, size: number) {
  const open = { action: 'open', behind: seat.raiserBehind } as const;
  return continuesAgainst(profile, calls, open, answeringSpot(seat, size));
}

/** Every profile that differs from the default in one setting, at each of its levels. */
const ONE_SETTING_CHANGED: Profile[] = (Object.keys(LEVELS) as (keyof Profile)[]).flatMap((key) =>
  LEVELS[key].map((level) => ({ ...DEFAULT_PROFILE, [key]: level })),
);

const expectChancesOfOne = ({ raise, call, fold }: Chances) => {
  HANDS.forEach((_, h) => {
    for (const chance of [raise[h]!, call[h]!, fold[h]!]) {
      expect(chance).toBeGreaterThanOrEqual(0);
      expect(chance).toBeLessThanOrEqual(1);
    }
    expect(raise[h]! + call[h]! + fold[h]!).toBeCloseTo(1, 12);
  });
  // Every action is a likelihood a range can be narrowed by.
  for (const action of [raise, call, fold]) {
    if (action.some((c) => c > 0)) Range.random().update(perHolding(action), 1);
  }
};

describe('openChances', () => {
  const straight: Profile = { ...DEFAULT_PROFILE, tricky: 0 };

  it('raises the top `raises` and limps the rest of the top `plays`', () => {
    const { raise, call } = openChances(straight, 8);
    expect(shareOfHands(raise)).toBeCloseTo(straight.raises, 12);
    expect(shareOfHands(call)).toBeCloseTo(straight.plays - straight.raises, 12);
    expect(raise[0]).toBe(1); // AA
  });

  it('grows raises with fewer players behind, by `positional`', () => {
    // Part 1's example: 12% with 8 behind, 12% × 1.375 = 16.5% with 2 behind.
    const profile = { ...straight, raises: 0.12, positional: 0.5 };
    expect(shareOfHands(openChances(profile, 8).raise)).toBeCloseTo(0.12, 12);
    expect(shareOfHands(openChances(profile, 2).raise)).toBeCloseTo(0.165, 12);
  });

  it('never raises more than it plays', () => {
    const profile = { ...straight, plays: 0.1, raises: 0.08, positional: 1 };
    expect(shareOfHands(openChances(profile, 0).raise)).toBeCloseTo(0.1, 12);
    expect(shareOfHands(openChances(profile, 0).call)).toBeCloseTo(0, 12);
  });

  it('makes a `tricky` share of raises with hands it would otherwise fold', () => {
    const { raise } = openChances(DEFAULT_PROFILE, 8);
    const { tricky, raises, plays } = DEFAULT_PROFILE;
    const [top, played] = [topOfOrder(DEFAULT_PROFILE, raises), topOfOrder(DEFAULT_PROFILE, plays)];
    // What the raising range keeps is (1 − tricky) of it; the rest comes from folding hands.
    const weaker = raise.map((r, h) => r - (1 - tricky) * top[h]!);
    raise.forEach((r, h) => expect(weaker[h]! > 1e-12).toBe(played[h]! < 1 && r > 0));
    expect(shareOfHands(weaker) / shareOfHands(raise)).toBeCloseTo(tricky, 12);
    expect(shareOfHands(raise)).toBeCloseTo(DEFAULT_PROFILE.raises, 12);
  });

  it('still plays `plays` when `tricky` moves raises onto folding hands', () => {
    // The strong hands that give up raising call, and as much of the weakest limps fold.
    const profile = { ...DEFAULT_PROFILE, plays: 0.25, raises: 0.12, positional: 1, tricky: 0.2 };
    for (const behind of [0, 4, 8]) {
      const { raise, call } = openChances(profile, behind);
      expect(shareOfHands(raise) + shareOfHands(call)).toBeCloseTo(profile.plays, 12);
    }
  });

  it('moves less than `tricky` of the raises when few hands limp', () => {
    // 25% played, 22.5% raised with 1 behind: only the 2.5% of limps can make room.
    const profile = { ...straight, plays: 0.25, raises: 0.12, positional: 1, tricky: 0.2 };
    const { raise } = openChances(profile, 1);
    const top = topOfOrder(profile, 0.225);
    const weaker = shareOfHands(raise.map((r, h) => Math.max(0, r - top[h]!)));
    expect(weaker).toBeCloseTo(0.025, 12);
    expect(shareOfHands(raise)).toBeCloseTo(0.225, 12);
  });

  it('gives every hand chances that add up to 1, for every level', () => {
    const tricky = { ...DEFAULT_PROFILE, tricky: 0.2 }; // AA's fold rounded below 0 here
    expectChancesOfOne(openChances(tricky, 8));
    for (const profile of ONE_SETTING_CHANGED) {
      for (const behind of [0, 4, 8]) expectChancesOfOne(openChances(profile, behind));
    }
  });
});

describe('continueChances', () => {
  it('never continues with more than `plays`, for every level and seat', () => {
    for (const profile of ONE_SETTING_CHANGED) {
      for (const seat of SEATS) {
        for (const size of SIZES) {
          expect(shareOfHands(continuesAt(profile, seat, size))).toBeLessThanOrEqual(
            profile.plays + 1e-12,
          );
        }
      }
    }
  });

  it('continues no more often as the raise grows, all-in included, for the default', () => {
    // A regression check, not a law (part 2): pots and ranges change with the size. It holds
    // here because the sticky hands fill most of what continues: at `sticky` 0 an all-in gets
    // a few more calls than a raise to 15, since at 0 chips behind a hand like TT takes its full
    // all-in share, while deeper it loses value after the flop.
    for (const seat of SEATS) {
      const shares = SIZES.map((size) => shareOfHands(continuesAt(DEFAULT_PROFILE, seat, size)));
      for (let s = 1; s < shares.length; s++) {
        expect(shares[s]!).toBeLessThanOrEqual(shares[s - 1]! + 1e-9);
      }
    }
  });

  it('keeps the sticky hands at any size, and drops hands outside `plays`', () => {
    const continues = continuesAt(DEFAULT_PROFILE, ANSWERING_SEATS.late, PRESENTED_STACK);
    const sticky = topOfOrder(DEFAULT_PROFILE, DEFAULT_PROFILE.sticky);
    const played = topOfOrder(DEFAULT_PROFILE, DEFAULT_PROFILE.plays);
    HANDS.forEach((_, h) => {
      if (sticky[h] === 1) expect(continues[h]).toBe(1);
      if (played[h] === 0) expect(continues[h]).toBe(0);
    });
  });

  it('calls a price it loses `gives` blinds on about half the time', () => {
    const coinFlip = continueChances({ ...DEFAULT_PROFILE, sticky: 0, plays: 1 }, () => -1);
    expect(coinFlip.every((c) => Math.abs(c - 0.5) < 1e-12)).toBe(true);
  });
});

describe('answerChances', () => {
  it('re-raises the top `reraises` share of what continues', () => {
    const profile = { ...DEFAULT_PROFILE, tricky: 0 };
    const continues = continuesAt(profile, ANSWERING_SEATS.late, 5);
    const answer = answerChances(profile, continues, ALL_HANDS);
    expectChancesOfOne(answer);
    expect(shareOfHands(answer.raise) / shareOfHands(continues)).toBeCloseTo(profile.reraises, 12);
    expect(answer.raise[0]).toBe(continues[0]); // AA re-raises whenever it continues
  });

  it('continues with each hand exactly as often once `tricky` moves re-raises', () => {
    // Moved re-raises come from hands that would call, so no hand outside part 2's bound raises.
    const profile = {
      ...DEFAULT_PROFILE,
      plays: 0.25,
      raises: 0.12,
      positional: 1,
      tricky: 0.2,
      sticky: 0.3,
      reraises: 0.12,
    };
    for (const seat of SEATS) {
      const continues = continuesAt(profile, seat, 5);
      const answer = answerChances(profile, continues, ALL_HANDS);
      HANDS.forEach((_, h) =>
        expect(answer.raise[h]! + answer.call[h]!).toBeCloseTo(continues[h]!, 12),
      );
    }
  });

  it('leaves positive weights after a limp then a re-raise the model calls unlikely', () => {
    // Part 1's test: plays 25%, raises 12%, tricky 0, sticky 25%.
    const profile = { ...DEFAULT_PROFILE, plays: 0.25, raises: 0.12, tricky: 0, sticky: 0.25 };
    const limps = openChances(profile, 8).call;
    const continues = continuesAt(profile, ANSWERING_SEATS.limper, 5);
    const reraises = answerChances(profile, continues, limps).raise;
    const range = Range.random().update(perHolding(limps), 1).update(perHolding(reraises), 1);
    const weights = range.weights();
    expect(weights.every((w) => Number.isFinite(w) && w > 0)).toBe(true);
    expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 12);
  });
});

describe('raisesSetting', () => {
  it('reads the `raises` trait as the levels of the `raises` setting', () => {
    expect(raisesSetting('rarely')).toBe(0.03);
    expect(raisesSetting('sometimes')).toBe(DEFAULT_PROFILE.raises);
    expect(raisesSetting('aLot')).toBe(0.12);
  });
});

describe('the calibrated default', () => {
  it('plays and raises more than the published totals, as part 1 expects', () => {
    // Calls of a raise count in VPIP and re-raises in PFR, but not in `plays` and `raises`.
    expect(DEFAULT_PROFILE.plays).toBeGreaterThanOrEqual(0.37);
    expect(DEFAULT_PROFILE.raises).toBeGreaterThan(0.06);
    expect(LEVELS.plays[1]).toBe(DEFAULT_PROFILE.plays);
  });
});

describe('topOfOrder', () => {
  it('cuts the same hands as topShare, counted per hand', () => {
    const order = orders.orders[DEFAULT_PROFILE.likesDraws].order.map(handOfKey);
    for (const share of [0, 0.0756, 0.1, 0.4645, 1]) {
      const perHand = new Float64Array(HANDS.length);
      const counts = new Float64Array(HANDS.length);
      topShare(order, share).forEach((weight, holding) => {
        perHand[HAND_OF_HOLDING[holding]!]! += weight;
        counts[HAND_OF_HOLDING[holding]!]! += 1;
      });
      const top = topOfOrder(DEFAULT_PROFILE, share);
      HANDS.forEach((_, h) => expect(top[h]).toBeCloseTo(perHand[h]! / counts[h]!, 9));
    }
  });
});
