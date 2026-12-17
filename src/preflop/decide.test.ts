import { describe, expect, it } from '@jest/globals';

import type { Action } from '../decision/decision';
import { CHART, type Hand } from '../hands/cards';
import { kindOf } from '../hands/categorize';
import { PLAYER_COUNTS, type PlayerCount } from '../players/players';
import type { HeroIn, Situation } from '../table/situation';
import { RAISE_SIZES } from '../table/size';
import { canSetFactor, decidePreflop, hasDecision, verdictOf, type PreflopInput } from './decide';
import { RAISES_LEVELS } from '../opponents/traits';
import { STACK_DEPTHS } from './policy';
import { handFromCode, strength } from './rules';

const HANDS = CHART.flat();
const hand = handFromCode;

/** Every situation the player can face before the flop with a choice to make. */
const SITUATIONS: readonly Situation[] = [
  { kind: 'unopened', heroIn: 'nothing' },
  { kind: 'unopened', heroIn: 'smallBlind' },
  ...(['nothing', 'smallBlind', 'bigBlind'] as const).flatMap((heroIn) =>
    [1, 2, 4].map((count): Situation => ({ kind: 'callers', heroIn, count })),
  ),
  ...(['raise', 'reraise'] as const).flatMap((kind) =>
    (['nothing', 'called', 'smallBlind', 'bigBlind', 'raised'] as const)
      .filter((heroIn) => kind === 'reraise' || heroIn !== 'raised')
      .flatMap((heroIn) =>
        RAISE_SIZES.flatMap((size) =>
          [0, 2].map((callers): Situation => ({ kind, heroIn, size, callers })),
        ),
      ),
  ),
];

/** Each situation with every stack, raiser and number of players behind that could go with it. */
function inputsFor(h: Hand): PreflopInput[] {
  return SITUATIONS.flatMap((situation) =>
    behindFor(situation.heroIn).flatMap((seatsBehind) =>
      STACK_DEPTHS.flatMap((stack) =>
        RAISES_LEVELS.map((raises) => ({
          hand: h,
          players: 9 as PlayerCount,
          situation,
          seatsBehind,
          stack,
          raises,
        })),
      ),
    ),
  );
}

function behindFor(heroIn: HeroIn): number[] {
  if (heroIn === 'smallBlind') return [1];
  if (heroIn === 'bigBlind') return [0];
  return [2, 3, 4, 5, 6, 7, 8];
}

/** Chips in, least to most. */
const ACTION_ORDER: readonly Action[] = ['fold', 'check', 'call', 'raise'];
const rank = (input: PreflopInput) => ACTION_ORDER.indexOf(verdictOf(input).action);

describe('pre-flop rules', () => {
  it('give every hand an answer in every situation with a choice', () => {
    for (const situation of SITUATIONS) {
      expect(hasDecision(situation, 9)).toBe(true);
      for (const h of HANDS) {
        expect(() => verdictOf({ hand: h, players: 9, situation, seatsBehind: 2 })).not.toThrow();
      }
    }
  });

  it('leave the big blind no choice when nobody came in', () => {
    expect(hasDecision({ kind: 'unopened', heroIn: 'bigBlind' }, 9)).toBe(false);
  });

  it('open a hand with fewer players behind whenever it opens with more', () => {
    for (const h of HANDS) {
      for (let behind = 3; behind <= 8; behind++) {
        const at = (seatsBehind: number) =>
          verdictOf({
            hand: h,
            players: 9,
            situation: { kind: 'unopened', heroIn: 'nothing' },
            seatsBehind,
          }).action;
        if (at(behind) === 'raise') expect(at(behind - 1)).toBe('raise');
      }
    }
  });

  it('never give a stronger hand of the same kind a weaker action', () => {
    const byKind = Map.groupBy(HANDS, (h) => kindOf(h).id);
    for (const hands of byKind.values()) {
      const sorted = [...hands].sort((a, b) => strength(a) - strength(b));
      const inputs = sorted.map(inputsFor);
      for (let i = 1; i < sorted.length; i++) {
        inputs[i]!.forEach((input, j) => {
          expect([input.hand, input.situation, rank(input)]).toEqual([
            input.hand,
            input.situation,
            Math.max(rank(input), rank(inputs[i - 1]![j]!)),
          ]);
        });
      }
    }
  });

  it('never fold aces', () => {
    for (const input of inputsFor(hand('AA'))) expect(verdictOf(input).action).not.toBe('fold');
  });

  it('never put in more chips than needed with seven-two offsuit', () => {
    for (const input of inputsFor(hand('72o'))) {
      expect(['fold', 'check']).toContain(verdictOf(input).action);
    }
  });

  it('never raise an all-in', () => {
    for (const h of HANDS) {
      for (const input of inputsFor(h)) {
        if ('size' in input.situation && input.situation.size === 'allIn') {
          expect(verdictOf(input).action).not.toBe('raise');
        }
      }
    }
  });

  it('play every table size, with the small blind heads-up opening as the button', () => {
    for (const players of PLAYER_COUNTS) {
      for (const h of HANDS) {
        const input: PreflopInput = {
          hand: h,
          players,
          situation: { kind: 'unopened', heroIn: 'smallBlind' },
          seatsBehind: 1,
        };
        expect(() => decidePreflop(input)).not.toThrow();
      }
    }
    const heads = (players: PlayerCount) =>
      verdictOf({
        hand: hand('K9o'),
        players,
        situation: { kind: 'unopened', heroIn: 'smallBlind' },
        seatsBehind: 1,
      }).action;
    expect([heads(2), heads(9)]).toEqual(['fold', 'fold']);
    const suitedKing = (players: PlayerCount) =>
      verdictOf({
        hand: hand('KJo'),
        players,
        situation: { kind: 'unopened', heroIn: 'smallBlind' },
        seatsBehind: 1,
      });
    expect(suitedKing(2)).toEqual({ action: 'raise', size: { blinds: 4 } });
    expect(suitedKing(9)).toEqual({ action: 'call' });
  });
});

describe('the pre-flop answer', () => {
  const unopened = (code: string, seatsBehind: number): PreflopInput => ({
    hand: hand(code),
    players: 9,
    situation: { kind: 'unopened', heroIn: 'nothing' },
    seatsBehind,
  });

  it('raises to 4 blinds with nobody in, and says how many players behind would fold it', () => {
    const decision = decidePreflop(unopened('QJs', 3));
    expect(decision.verdict).toEqual({ action: 'raise', size: { blinds: 4 } });
    expect(decision.factors.map((f) => f.factor.id)).toEqual(['behind']);
    const [behind] = decision.factors;
    expect(behind!.assumed).toBe(false);
    expect(behind!.flips.map((f) => [f.value, f.verdict.action])).toEqual([[5, 'fold']]);
  });

  it('adds a blind to the raise for each caller', () => {
    const decision = decidePreflop({
      hand: hand('AKo'),
      players: 9,
      situation: { kind: 'callers', heroIn: 'nothing' },
      seatsBehind: 4,
    });
    expect(decision.verdict).toEqual({ action: 'raise', size: { blinds: 5 } });
    const callers = decision.factors.find((f) => f.factor.id === 'callers')!;
    expect(callers.assumed).toBe(true);
    expect(callers.flips.map((f) => f.verdict)).toEqual([{ action: 'raise', size: { blinds: 6 } }]);
  });

  it('checks the big blind behind callers rather than folding', () => {
    expect(
      verdictOf({
        hand: hand('72o'),
        players: 9,
        situation: { kind: 'callers', heroIn: 'bigBlind', count: 3 },
        seatsBehind: 0,
      }),
    ).toEqual({ action: 'check' });
  });

  it('calls a small raise with a low pair when deep, and says what folds it', () => {
    const decision = decidePreflop({
      hand: hand('55'),
      players: 9,
      situation: { kind: 'raise', heroIn: 'nothing' },
      seatsBehind: 4,
    });
    expect(decision.verdict).toEqual({ action: 'call' });
    const flips = Object.fromEntries(
      decision.factors.map((f) => [
        f.factor.id,
        f.flips.map((flip) => [flip.value, flip.verdict.action]),
      ]),
    );
    expect(flips).toEqual({
      size: [['big', 'fold']],
      stack: [['short', 'fold']],
      raises: [],
      callers: [],
    });
    expect(decision.factors.map((f) => f.assumed)).toEqual([true, true, true, true]);
  });

  it('re-raises queens over a raise, by 3 times plus 1 per caller, unless the raiser rarely raises', () => {
    const decision = decidePreflop({
      hand: hand('QQ'),
      players: 9,
      situation: { kind: 'raise', heroIn: 'nothing', callers: 1 },
      seatsBehind: 4,
    });
    expect(decision.verdict).toEqual({ action: 'raise', size: { timesTheirRaise: 4 } });
    const raises = decision.factors.find((f) => f.factor.id === 'raises')!;
    expect(raises.flips.map((f) => [f.value, f.verdict])).toEqual([['rarely', { action: 'call' }]]);
  });

  it('lets a tap set every factor but the players behind, which come from the table', () => {
    const input: PreflopInput = {
      hand: hand('55'),
      players: 9,
      situation: { kind: 'callers', heroIn: 'nothing' },
      seatsBehind: 4,
    };
    const decision = decidePreflop(input);
    const canSet = canSetFactor(input, 'tap');
    expect(decision.factors.map((f) => [f.factor.id, canSet(f)])).toEqual([
      ['callers', true],
      ['behind', false],
    ]);
  });

  it('lets a tap set the raiser’s habit only once it knows which seat raised', () => {
    const facing = (raiser?: number): PreflopInput => ({
      hand: hand('QQ'),
      players: 9,
      situation: { kind: 'raise', heroIn: 'nothing', raiser },
      seatsBehind: 4,
    });
    for (const [raiser, settable] of [
      [undefined, false],
      [4, true],
    ] as const) {
      const input = facing(raiser);
      const raises = decidePreflop(input).factors.find((f) => f.factor.id === 'raises')!;
      expect(canSetFactor(input, 'tap')(raises)).toBe(settable);
    }
  });

  it('names only seat counts the table can have, with the callers already in front', () => {
    const decision = decidePreflop({
      hand: hand('99'),
      players: 9,
      situation: { kind: 'callers', heroIn: 'nothing', count: 3 },
      seatsBehind: 2,
    });
    const behind = decision.factors.find((f) => f.factor.id === 'behind')!;
    expect(behind.factor.values.at(-1)).toBe(5);
  });

  it('counts the seats behind the player among the callers once the player has raised', () => {
    const decision = decidePreflop({
      hand: hand('QQ'),
      players: 9,
      situation: { kind: 'reraise', heroIn: 'raised', size: 'small', callers: 4 },
      seatsBehind: 6,
    });
    const callers = decision.factors.find((f) => f.factor.id === 'callers')!;
    expect(callers.factor.values.at(-1)).toBe(7);
    expect(callers.value).toBe(4);
  });
});
