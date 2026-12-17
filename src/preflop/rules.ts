import { kindOf } from '../hands/categorize';
import type { Hand } from '../hands/cards';
import { parsePick, pickedHand } from '../hands/pick';
import { winRate } from '../hands/math/winRate';
import type { HeroIn, Situation } from '../table/situation';
import type { RaiseSize } from '../table/size';
import type { RaisesLevel } from '../opponents/traits';

export type SituationKind = Situation['kind'];

/**
 * Hands of one kind (`HAND_KINDS` id). With `from`, only the hands of that kind at least as
 * strong as it, by all-in win share at 9 players (`winRate`), so "stronger" is defined inside a
 * kind. That order puts suited hands high: top cards run AKs, AQs, KQs, AJs, AKo, AQo, KQo, AJo,
 * so "from AKo" covers the four suited ones too.
 */
export interface HandEntry {
  readonly kind: string;
  /** The weakest hand it covers, as a hand code: "QQ", "AQo", "98s". */
  readonly from?: string;
}

/**
 * One line of the table: the hands that take `action`, and the limits it holds within. A limit
 * left out holds always.
 */
export interface Rule {
  readonly action: 'raise' | 'call';
  readonly hands: readonly HandEntry[];
  /** Open only with at most this many players still to act behind you. */
  readonly maxBehind?: number;
  /** Only when at least this many players called before you. */
  readonly minCallers?: number;
  /** Only against a raise up to this size. */
  readonly maxSize?: RaiseSize;
  /** Only when you and the raiser are both deep (`DEEP_STACK_BLINDS`). */
  readonly deep?: true;
  /** Only when the raiser raises at least this often. */
  readonly raises?: RaisesLevel;
}

/**
 * One raise before you. PS: re-raise AA to QQ; call with JJ to 22 only when both stacks are 20
 * times the call. PL: call with the top of the raiser's range, AA to 99 and AK to AJ, and with
 * suited connectors in position. Here JJ and TT call at any depth, as PL has them, since they
 * often win without improving; 99 to 22 mostly win by making three of a kind, so only they
 * need the deep stacks that pay for it. Only AA, KK, QQ and AKs call an all-in. The raiser's
 * habit moves the line: re-raise only AA and KK against a raiser who rarely raises, QQ and AKs
 * too against one who raises sometimes, and JJ, TT and AQs too against one who raises a lot.
 */
const FACING_RAISE: readonly Rule[] = [
  { action: 'raise', maxSize: 'big', hands: [{ kind: 'big-pair', from: 'KK' }] },
  {
    action: 'raise',
    maxSize: 'big',
    raises: 'sometimes',
    hands: [
      { kind: 'big-pair', from: 'QQ' },
      { kind: 'top-cards', from: 'AKs' },
    ],
  },
  {
    action: 'raise',
    maxSize: 'big',
    raises: 'aLot',
    hands: [{ kind: 'big-pair' }, { kind: 'top-cards', from: 'AQs' }],
  },
  {
    action: 'call',
    hands: [
      { kind: 'big-pair', from: 'QQ' },
      { kind: 'top-cards', from: 'AKs' },
    ],
  },
  {
    action: 'call',
    maxSize: 'big',
    hands: [{ kind: 'big-pair' }, { kind: 'top-cards', from: 'AKo' }],
  },
  { action: 'call', maxSize: 'small', hands: [{ kind: 'top-cards', from: 'AQo' }] },
  {
    action: 'call',
    maxSize: 'small',
    deep: true,
    hands: [{ kind: 'middle-pair' }, { kind: 'low-pair' }],
  },
  {
    action: 'call',
    maxSize: 'small',
    deep: true,
    minCallers: 1,
    hands: [{ kind: 'suited-faces' }, { kind: 'suited-connector' }],
  },
];

const FACING_RERAISE: readonly Rule[] = [
  { action: 'raise', maxSize: 'big', hands: [{ kind: 'big-pair', from: 'KK' }] },
  { action: 'call', hands: [{ kind: 'big-pair', from: 'KK' }] },
];

/**
 * The rules for each situation, by what the player has already put in. Within a list the first
 * rule whose hands and limits match gives the action, so stronger actions come first. A hand no
 * rule matches folds, or checks when it owes nothing.
 *
 * Values: published opinions, not computed. They are standard full-ring ranges, taken tight
 * where sources differ, and stand until a computed opponent model generates them. Sources:
 * - PS: PokerStrategy, "How to Play Before the Flop, Poker Starting Hands" (10-handed chart).
 * - PL: PokerListings, "How to Play Hold'em Before the Flop: Beginners Guide".
 * - PN: PokerNews, "Preflop Raising in Live $1/$2 No-Limit Hold'em Cash Games".
 */
export const RULES: Readonly<
  Record<SituationKind, Readonly<Partial<Record<HeroIn, readonly Rule[]>>>>
> = {
  unopened: {
    // PS: early raises TT+ and AK; late adds AQ, AJ, the broadway cards, suited aces, suited
    // connectors and small pairs. PL: AQ, AJs, KQs and good pairs are fine early.
    nothing: [
      { action: 'raise', hands: [{ kind: 'big-pair' }, { kind: 'top-cards', from: 'AKo' }] },
      {
        action: 'raise',
        maxBehind: 6,
        hands: [
          { kind: 'middle-pair' },
          { kind: 'top-cards', from: 'AQo' },
          { kind: 'suited-faces', from: 'KJs' },
        ],
      },
      {
        action: 'raise',
        maxBehind: 4,
        hands: [
          { kind: 'top-cards' },
          { kind: 'suited-faces' },
          { kind: 'suited-ace', from: 'A9s' },
        ],
      },
      {
        action: 'raise',
        maxBehind: 3,
        hands: [
          { kind: 'low-pair' },
          { kind: 'suited-ace' },
          { kind: 'suited-connector' },
          { kind: 'face-cards' },
        ],
      },
    ],
    // Only the big blind is behind, but you play the hand out of position. PS: the blinds
    // complete with small pairs.
    smallBlind: [
      {
        action: 'raise',
        hands: [
          { kind: 'big-pair' },
          { kind: 'middle-pair' },
          { kind: 'top-cards' },
          { kind: 'suited-faces' },
          { kind: 'suited-ace', from: 'A9s' },
        ],
      },
      {
        action: 'call',
        hands: [
          { kind: 'low-pair' },
          { kind: 'suited-ace' },
          { kind: 'suited-connector' },
          { kind: 'face-cards' },
        ],
      },
    ],
  },
  callers: {
    // PN, PS: raise strong hands over callers, 1 blind more per caller. PL: call behind them
    // with pairs, suited aces, suited face cards and suited connectors from middle position on;
    // weaker suited and face cards only late and with at least two callers.
    nothing: [
      { action: 'raise', hands: [{ kind: 'big-pair' }, { kind: 'top-cards' }] },
      {
        action: 'call',
        maxBehind: 6,
        hands: [
          { kind: 'middle-pair' },
          { kind: 'low-pair' },
          { kind: 'suited-ace' },
          { kind: 'suited-faces' },
          { kind: 'suited-connector' },
        ],
      },
      {
        action: 'call',
        maxBehind: 3,
        minCallers: 2,
        hands: [{ kind: 'suited-king' }, { kind: 'face-cards' }, { kind: 'suited-gapper' }],
      },
    ],
    // Completing costs half a blind, so the small blind calls with every hand that can make a
    // strong hand.
    smallBlind: [
      { action: 'raise', hands: [{ kind: 'big-pair' }, { kind: 'top-cards', from: 'AQo' }] },
      {
        action: 'call',
        hands: [
          { kind: 'top-cards' },
          { kind: 'middle-pair' },
          { kind: 'low-pair' },
          { kind: 'suited-ace' },
          { kind: 'suited-faces' },
          { kind: 'suited-connector' },
          { kind: 'face-cards' },
          { kind: 'suited-king' },
          { kind: 'suited-gapper' },
        ],
      },
    ],
    // The big blind sees the flop for free; it raises only its strongest hands, out of position.
    bigBlind: [
      { action: 'raise', hands: [{ kind: 'big-pair' }, { kind: 'top-cards', from: 'AQo' }] },
    ],
  },
  raise: {
    nothing: FACING_RAISE,
    called: FACING_RAISE,
    smallBlind: FACING_RAISE,
    // The big blind already has a blind in, so it also calls a small raise with the hands
    // that play well after the flop.
    bigBlind: [
      ...FACING_RAISE,
      {
        action: 'call',
        maxSize: 'small',
        hands: [
          { kind: 'top-cards' },
          { kind: 'suited-ace' },
          { kind: 'suited-faces' },
          { kind: 'suited-connector' },
        ],
      },
    ],
  },
  // PS: against more than one raise play only AA and KK.
  reraise: {
    nothing: FACING_RERAISE,
    called: FACING_RERAISE,
    smallBlind: FACING_RERAISE,
    bigBlind: FACING_RERAISE,
    // Having raised first, you call a small re-raise with the next best hands too.
    raised: [
      ...FACING_RERAISE,
      {
        action: 'call',
        maxSize: 'small',
        hands: [
          { kind: 'big-pair', from: 'QQ' },
          { kind: 'top-cards', from: 'AKs' },
        ],
      },
    ],
  },
};

/** The rules for the situation; `undefined` where the player has no decision to make. */
export function rulesFor(kind: SituationKind, heroIn: HeroIn): readonly Rule[] | undefined {
  return RULES[kind][heroIn];
}

/** A hand as the rules compare it: its kind, and its place inside the kind. */
export interface HandStrength {
  readonly kind: string;
  readonly strength: number;
}

export function handStrength(hand: Hand): HandStrength {
  return { kind: kindOf(hand).id, strength: strength(hand) };
}

/** Each `from` in the rules, as a strength; the codes are parsed once. */
const FROM_STRENGTH = new Map<string, number>();

/** Whether a hand is one of the entry's hands. */
export function covers(entry: HandEntry, hand: HandStrength): boolean {
  if (hand.kind !== entry.kind) return false;
  if (entry.from === undefined) return true;
  let from = FROM_STRENGTH.get(entry.from);
  if (from === undefined) {
    from = strength(handFromCode(entry.from));
    FROM_STRENGTH.set(entry.from, from);
  }
  return hand.strength >= from;
}

/** The order of hands inside a kind: the all-in win share at a full table. */
export function strength(hand: Hand): number {
  return winRate(hand, 9);
}

/** A hand written as a code in the rules. */
export function handFromCode(code: string): Hand {
  const hand = pickedHand(parsePick(code));
  if (!hand) throw new Error(`"${code}" in the pre-flop rules is not a hand`);
  return hand;
}
