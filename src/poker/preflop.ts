import { rankValue } from './cards';
import { type HandCode, handShape, parseRange } from './hands';

/**
 * Where you sit relative to the button. Later positions act after more players,
 * so they see more before deciding and can play more hands.
 */
export type Position = 'early' | 'middle' | 'late' | 'smallBlind' | 'bigBlind';

/** What happened before the action reached you. */
export type Situation = 'unopened' | 'limpers' | 'raised';

export type Action = 'fold' | 'call' | 'raise';

export type Tier = 'premium' | 'strong' | 'medium' | 'weak';

export const POSITION_LABEL: Record<Position, string> = {
  early: 'Early position',
  middle: 'Middle position',
  late: 'Cutoff / Button',
  smallBlind: 'Small blind',
  bigBlind: 'Big blind',
};

export const SITUATION_LABEL: Record<Situation, string> = {
  unopened: 'Folded to you',
  limpers: 'One or more players limped (just called the blind)',
  raised: 'Someone raised',
};

/**
 * Ranges for a typical 9-handed, 100-big-blind cash game. They are simplified
 * from common solver outputs into something a person can memorize.
 */
const OPEN: Record<Exclude<Position, 'bigBlind'>, string> = {
  early: '66+, ATs+, KTs+, QTs+, JTs, AJo+, KQo',
  middle: '44+, A8s+, A5s-A4s, K9s+, Q9s+, J9s+, T9s, 98s, ATo+, KJo+, QJo',
  late:
    '22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A7o+, A5o, KTo+, QTo+, JTo',
  smallBlind:
    '22+, A2s+, K8s+, Q9s+, J9s+, T8s+, 98s, 87s, 76s, 65s, A8o+, KTo+, QTo+, JTo',
};

const RERAISE = parseRange('TT+, AQs+, AKo');
const CALL_RAISE = parseRange('22-99, AJs-ATs, KQs, KJs, QJs, JTs, T9s, 98s, 87s, 76s, 65s, AQo');
const BB_DEFEND_EXTRA = parseRange(
  'A9s-A2s, KTs-K9s, QTs-Q9s, J9s, T8s, 97s, 86s, 54s, AJo-A9o, KQo-KTo, QJo-QTo, JTo',
);

const ISO_RAISE = parseRange('88+, ATs+, KJs+, AJo+, KQo');
const OVERLIMP = parseRange('22-77, A9s-A2s, KTs-K9s, QTs+, J9s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s');

const OPEN_SETS = Object.fromEntries(
  Object.entries(OPEN).map(([pos, notation]) => [pos, parseRange(notation)]),
) as Record<Exclude<Position, 'bigBlind'>, Set<HandCode>>;

export function openRange(position: Exclude<Position, 'bigBlind'>): Set<HandCode> {
  return OPEN_SETS[position];
}

/** The recommended action for a hand. */
export function recommend(hand: HandCode, position: Position, situation: Situation): Action {
  if (situation === 'raised') {
    if (RERAISE.has(hand)) return 'raise';
    if (CALL_RAISE.has(hand)) return 'call';
    if (position === 'bigBlind' && BB_DEFEND_EXTRA.has(hand)) return 'call';
    return 'fold';
  }
  if (situation === 'limpers') {
    if (ISO_RAISE.has(hand)) return 'raise';
    // Limping behind is cheap, so the big blind can also check its option for free.
    if (OVERLIMP.has(hand) || position === 'bigBlind') return 'call';
    return 'fold';
  }
  // Unopened: raise or fold. The big blind wins the pot when everyone folds to it.
  if (position === 'bigBlind') return 'call';
  return OPEN_SETS[position].has(hand) ? 'raise' : 'fold';
}

/** The tiers the app teaches with, following the strong / medium / weak split. */
export function tier(hand: HandCode): Tier {
  if (RERAISE.has(hand)) return 'premium';
  if (OPEN_SETS.early.has(hand)) return 'strong';
  if (OPEN_SETS.late.has(hand)) return 'medium';
  return 'weak';
}

/** A short, specific reason for the recommendation, written for a learner. */
export function explain(hand: HandCode, position: Position, situation: Situation): string {
  const action = recommend(hand, position, situation);
  const s = handShape(hand);
  const reasons: string[] = [];

  if (s.pair && rankValue(s.hi) <= rankValue('9')) {
    reasons.push(
      'Small and middle pairs mostly win by flopping a set, which happens about 1 time in 8.5. ' +
        'So they want to see a flop cheaply, and they rarely want to re-raise: a re-raise gets called ' +
        'by bigger pairs and folds out the hands you beat.',
    );
    if (situation === 'raised') {
      reasons.push(
        'Rule of thumb: call a raise with a small pair only when the raise is at most 1/15 of ' +
          'the smaller stack, so one set pays for all the misses.',
      );
    }
  } else if (s.pair || RERAISE.has(hand)) {
    reasons.push('This is a premium hand: you are usually ahead, so build the pot now.');
  } else if (s.suited && s.gap <= 1 && rankValue(s.hi) <= rankValue('T')) {
    reasons.push(
      'Suited connectors rarely win unimproved. They make straights and flushes that win big pots, ' +
        'so they need position and a cheap price.',
    );
  } else if (s.hi === 'A' && s.suited && rankValue(s.lo) <= rankValue('9')) {
    reasons.push(
      'A small suited ace makes the best possible flush, but when you pair the ace, a bigger kicker ' +
        'often beats you. Play it from late position or cheaply, not from early.',
    );
  } else if (!s.suited && (rankValue(s.lo) >= rankValue('T') || s.hi === 'A')) {
    reasons.push(
      'Offsuit hands like QJ, KJ or A9 look good but are "dominated" by the hands that raise: ' +
        'AQ, KQ and AJ share a card with you and have a better kicker, so pairing up still loses.',
    );
  } else if (action === 'fold') {
    reasons.push('This hand loses more than it wins from here, even when it hits.');
  }

  if (situation === 'unopened' && position !== 'bigBlind') {
    reasons.push(
      action === 'raise'
        ? 'When it is folded to you, raise (to about 2.5–3 big blinds) rather than limp: you can win the blinds right away, and you take the lead.'
        : `This hand is not in the ${POSITION_LABEL[position].toLowerCase()} opening range. Limping instead invites a raise behind you.`,
    );
  }
  if (situation === 'unopened' && position === 'bigBlind') {
    reasons.push('Everyone folded to you, so you win the blinds.');
  }
  if (position === 'early' && action === 'fold' && OPEN_SETS.late.has(hand)) {
    reasons.push(
      'From the button this hand would be a raise. Position changes everything for medium hands: ' +
        'acting last lets you see what others do before you put in more chips.',
    );
  }
  if (position === 'bigBlind' && situation === 'raised' && BB_DEFEND_EXTRA.has(hand)) {
    reasons.push(
      'In the big blind you already have one big blind in the pot, so calling costs less and you can defend wider.',
    );
  }
  return reasons.join(' ');
}
