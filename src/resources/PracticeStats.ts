import { Endpoint, Entity } from '@data-client/endpoint';

import { loadSaved, save } from '../storage/device';

/** How often the player has seen and missed one kind of hand in practice. */
export interface KindRecord {
  readonly seen: number;
  readonly missed: number;
}

interface StatsData {
  readonly id: 'hands';
  readonly answered: number;
  readonly correct: number;
  readonly bestStreak: number;
  readonly kinds: Readonly<Record<string, KindRecord>>;
}

/** The player's record in the hand practice drill, saved on the device. */
export class PracticeStats extends Entity {
  readonly id = 'hands';
  readonly answered: number = 0;
  readonly correct: number = 0;
  readonly bestStreak: number = 0;
  readonly kinds: Readonly<Record<string, KindRecord>> = {};

  static key = 'PracticeStats';

  /** Kinds missed at least once, most often missed first. */
  get mostMissed(): readonly { id: string; record: KindRecord }[] {
    return Object.entries(this.kinds)
      .filter(([, record]) => record.missed > 0)
      .map(([id, record]) => ({ id, record }))
      .sort((a, b) => b.record.missed - a.record.missed || a.id.localeCompare(b.id));
  }
}

const SAVED = 'practice-hands';
const EMPTY: StatsData = { id: 'hands', answered: 0, correct: 0, bestStreak: 0, kinds: {} };

function stored(): StatsData {
  const saved = loadSaved(SAVED) as Partial<StatsData> | undefined;
  const count = (n: unknown) => (typeof n === 'number' && n >= 0 ? n : 0);
  return {
    id: 'hands',
    answered: count(saved?.answered),
    correct: count(saved?.correct),
    bestStreak: count(saved?.bestStreak),
    kinds: saved?.kinds && typeof saved.kinds === 'object' ? saved.kinds : {},
  };
}

export interface Answer {
  /** The kind of hand that was dealt. */
  readonly kind: string;
  readonly correct: boolean;
  /** The streak after this answer. */
  readonly streak: number;
}

/** The record with one more answer in it. */
export function withAnswer(stats: StatsData, answer: Answer): StatsData {
  const before = stats.kinds[answer.kind] ?? { seen: 0, missed: 0 };
  return {
    ...stats,
    answered: stats.answered + 1,
    correct: stats.correct + (answer.correct ? 1 : 0),
    bestStreak: Math.max(stats.bestStreak, answer.streak),
    kinds: {
      ...stats.kinds,
      [answer.kind]: { seen: before.seen + 1, missed: before.missed + (answer.correct ? 0 : 1) },
    },
  };
}

/** The saved practice record; read once, then kept in the store. */
export const getPracticeStats = new Endpoint(async () => stored(), {
  schema: PracticeStats,
  name: 'getPracticeStats',
  dataExpiryLength: Infinity,
});

/** Add one practice answer to the record, shown at once and saved on the device. */
export const recordAnswer = new Endpoint(
  async (answer: Answer) => {
    const next = withAnswer(stored(), answer);
    save(SAVED, next);
    return next;
  },
  {
    schema: PracticeStats,
    name: 'recordAnswer',
    sideEffect: true,
    getOptimisticResponse(snap, answer) {
      const stats = snap.get(PracticeStats, { id: 'hands' });
      return withAnswer(stats ?? EMPTY, answer);
    },
  },
);
