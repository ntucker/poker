import type { Factor } from '../decision/decision';
import { HERO, isSeat, type Table } from '../table/table';

/**
 * How another player plays, as the player judges them: each trait is three ordered levels and
 * the level assumed until the player sets one. Traits stand in for the profiles of
 * `player-model.md`; a feature reads only the trait of the seat its situation depends on.
 */
export interface Trait<Level extends string, Id extends TraitId> {
  readonly id: Id;
  readonly levels: readonly [Level, Level, Level];
  readonly fallback: Level;
}

/** How often a player raises before the flop. The pre-flop rules read the raiser's. */
export const RAISES_LEVELS = ['rarely', 'sometimes', 'aLot'] as const;
export type RaisesLevel = (typeof RAISES_LEVELS)[number];
export const RAISES: Trait<RaisesLevel, 'raises'> = {
  id: 'raises',
  levels: RAISES_LEVELS,
  fallback: 'sometimes',
};

/** How often a big bet is a bluff. The answer facing a bet on the last card reads the bettor's. */
export const BLUFFS_BIG_LEVELS = ['rarely', 'sometimes', 'often'] as const;
export type BluffsBigLevel = (typeof BLUFFS_BIG_LEVELS)[number];
export const BLUFFS_BIG: Trait<BluffsBigLevel, 'bluffsBig'> = {
  id: 'bluffsBig',
  levels: BLUFFS_BIG_LEVELS,
  fallback: 'rarely',
};

/** The levels the player set on one seat; a trait left out takes its fallback. */
export interface SeatTraits {
  readonly raises?: RaisesLevel;
  readonly bluffsBig?: BluffsBigLevel;
}
export type TraitId = keyof SeatTraits;

const TRAITS: { readonly [Id in TraitId]-?: Trait<NonNullable<SeatTraits[Id]>, Id> } = {
  raises: RAISES,
  bluffsBig: BLUFFS_BIG,
};

/** What the player set, per seat other than their own. A seat with nothing set is left out. */
export type TableTraits = Readonly<Partial<Record<number, SeatTraits>>>;

export const NO_TRAITS: TableTraits = {};

/** A table with how the player judges each other seat. */
export type JudgedTable = Table & { readonly traits: TableTraits };

function isLevel<Level extends string>(
  trait: Trait<Level, TraitId>,
  value: unknown,
): value is Level {
  return trait.levels.includes(value as Level);
}

/** A trait as a factor of a decision whose input keeps the level at `get`. */
export function traitFactor<Input, Level extends string, Id extends TraitId>(
  trait: Trait<Level, Id>,
  get: (input: Input) => Level | undefined,
  set: (input: Input, level: Level) => Input,
): Factor<Input, Level, Id> {
  return { id: trait.id, values: trait.levels, ordered: true, fallback: trait.fallback, get, set };
}

/**
 * `traits` with the levels in `change` set on `seat`; a trait set to undefined is cleared. A
 * seat left with nothing set is dropped.
 */
export function withTraits(traits: TableTraits, seat: number, change: SeatTraits): TableTraits {
  const merged = Object.entries({ ...traits[seat], ...change }).filter(([, l]) => l !== undefined);
  const { [seat]: _, ...others } = traits;
  return merged.length === 0 ? others : { ...others, [seat]: Object.fromEntries(merged) };
}

/**
 * Saved traits read back for `table`: only the seats it has, other than the player's, and only
 * levels each trait has. Anything else is dropped, so a smaller table forgets the seats it lost.
 */
export function traitsFrom(saved: unknown, table: Pick<Table, 'players'>): TableTraits {
  if (typeof saved !== 'object' || saved === null) return NO_TRAITS;
  const seats = Object.entries(saved as Record<string, unknown>).flatMap(([key, value]) => {
    const seat = Number(key);
    if (!isSeat(table, seat) || seat === HERO) return [];
    const seatTraits = seatTraitsFrom(value);
    return Object.keys(seatTraits).length === 0 ? [] : [[seat, seatTraits] as const];
  });
  return Object.fromEntries(seats);
}

function seatTraitsFrom(saved: unknown): SeatTraits {
  const levels = (saved ?? {}) as Partial<Record<TraitId, unknown>>;
  const ids = Object.keys(TRAITS) as TraitId[];
  return Object.fromEntries(
    ids.filter((id) => isLevel<string>(TRAITS[id], levels[id])).map((id) => [id, levels[id]]),
  );
}
