/**
 * The multiway band error gate (`scripts/multiway-gate.ts`): its settings, the spots it records,
 * and its two rules, shared with the test that checks its saved verdicts.
 */
import { AFTER_FLOP_LEVELS, type AfterFlopLevel } from './afterFlop';
import { multiwayValueAt, type MultiwayKey } from './multiwayTable';

export const GATE_SETTINGS = {
  spotsPerKind: 40,
  /** Deals per direct simulation, on `flops` flops drawn by weight. */
  deals: 20_000,
  flops: 200,
  /** Each spot is priced at 0.05, 0.10, …, 0.50 of the pot. */
  prices: Array.from({ length: 10 }, (_, i) => (i + 1) * 0.05),
  /** The share of a kind's answers that may change beyond noise before the kind is rough (plan: 1 in 20). */
  roughShare: 1 / 20,
} as const;

export const GATE_KINDS = ['soft', 'differing', 'mixed', 'between'] as const;
export type GateKind = (typeof GATE_KINDS)[number];

/** A value per flop pot from a simulation, and its standard error. */
export interface Estimate {
  readonly mean: number;
  readonly error: number;
}

/** One reference spot as `flop/multiway-gate.json` records it, unrounded. */
export interface GateSpot extends Omit<MultiwayKey, 'level'> {
  readonly kind: GateKind;
  readonly hand: string;
  readonly depth: number;
  /** How many seats play each `afterFlop` level. */
  readonly levels: Record<AfterFlopLevel, number>;
  readonly direct: Estimate;
  /** The shipped answer: `storedValue`. */
  readonly stored: number;
  readonly projection: Estimate;
}

/** The app's reading of a spot: each level's stored value, weighted by the seats that play it. */
export function storedValue(
  values: Float32Array,
  spot: Omit<GateSpot, 'kind' | 'hand' | 'direct' | 'stored' | 'projection'>,
): number {
  return AFTER_FLOP_LEVELS.filter((level) => spot.levels[level] > 0).reduce(
    (sum, level) =>
      sum +
      (spot.levels[level] / spot.opponents) *
        multiwayValueAt(values, { ...spot, level }, spot.depth),
    0,
  );
}

/**
 * The prices at which `stored` and the direct simulation answer the call differently, with the
 * simulation's mean more than twice its standard error from the price.
 */
export function changedBeyondNoise(stored: number, direct: Estimate): number[] {
  return GATE_SETTINGS.prices.filter(
    (price) =>
      stored >= price !== direct.mean >= price && Math.abs(direct.mean - price) > 2 * direct.error,
  );
}
