/**
 * The player's after-flop policy: the best response to a fixed opponent policy over a stated
 * distribution of deals (part 3 of `docs/plans/opponent-model.md`).
 *
 * The player decides by an information key: the street, its own strength, the betting so far on
 * the street, and what the `Game` fixes (position, depth; the caller fixes the pre-flop line by
 * the deals it weighs). The key forgets earlier streets' betting, so there is no exact backward
 * induction. Instead each sweep improves the policy street by street, river first: at every key
 * it takes the action worth most on average over the deals that reach the key, with the rest of
 * the policy held. Sweeps repeat until no key changes. That finds a policy no single key can
 * improve, which depends on where it starts, so `bestOfStarts` tries several starts.
 */
import { cellWidth } from './cells';
import {
  foldValue,
  forEachStreetPath,
  pathChance,
  playerSeat,
  potAfter,
  showdownValues,
  streetValues,
  type Game,
  type StreetPath,
  valueTable,
} from './game';
import { ACTIONS, MAX_ACTIONS, policyIndex, SITUATIONS, type Policy } from './policy';
import { STREETS } from './strength';

/** A gain smaller than this share of a key's weight keeps the current action. */
const TIE = 1e-9;

export interface Trained {
  readonly policy: Policy;
  readonly sweeps: number;
  /** Whether the last sweep changed no key; false when `maxSweeps` ran out first. */
  readonly converged: boolean;
}

/** A trained policy, the start it came from, and every start's value on the training deals. */
export interface TrainedFromStarts extends Trained {
  readonly start: string;
  /** Each start's trained policy's value per flop pot, by start name. */
  readonly values: Readonly<Record<string, number>>;
}

/**
 * The best response from each of `starts`, keeping the one worth most over `weights`; ties keep
 * the earlier start.
 */
export function bestOfStarts(
  game: Game,
  weights: Float64Array,
  starts: Readonly<Record<string, Policy>>,
): TrainedFromStarts {
  return bestOf(
    starts,
    (start) => bestResponse(playing(game, start), weights),
    (policy) => policyValue(playing(game, policy), weights),
  );
}

/**
 * Trains from each of `starts` and keeps the trained policy `value` rates highest; ties keep the
 * earlier start.
 */
export function bestOf(
  starts: Readonly<Record<string, Policy>>,
  train: (start: Policy) => Trained,
  value: (policy: Policy) => number,
): TrainedFromStarts {
  const values: Record<string, number> = {};
  let best: (Trained & { start: string }) | undefined;
  let bestValue = -Infinity;
  for (const [start, player] of Object.entries(starts)) {
    const trained = train(player);
    values[start] = value(trained.policy);
    if (Number.isNaN(values[start])) {
      throw new RangeError(`start ${start} has no value: its training deals have no weight`);
    }
    if (values[start] > bestValue) {
      best = { ...trained, start };
      bestValue = values[start];
    }
  }
  if (!best) throw new RangeError('training needs at least one start');
  return { ...best, values };
}

/** `game` with the player on `policy`, a trained table rather than habits. */
export const playing = (game: Game, policy: Policy): Game => ({
  ...game,
  player: { table: policy, habits: false },
});

/** The player's average value per flop pot in `game` over deals weighted by `weights`. */
export function policyValue(game: Game, weights: Float64Array): number {
  const values = valueTable(game);
  let total = 0;
  let weight = 0;
  weights.forEach((w, cell) => {
    total += w * values[cell]!;
    weight += w;
  });
  return total / weight;
}

/**
 * The best response, starting from `game.player`, for deals weighted by `weights` (one weight
 * per cell, as `valueTable` lays cells out).
 */
export function bestResponse(game: Game, weights: Float64Array, maxSweeps = 30): Trained {
  let policy: Policy = game.player.table.slice();
  for (let sweep = 1; sweep <= maxSweeps; sweep++) {
    let changed = false;
    for (let street = STREETS.length - 1; street >= 0; street--) {
      const current = playing(game, policy);
      const action = actionValues(current, street, weightsAt(current, street, weights));
      const next = improved(policy, street, action);
      if (next) {
        policy = next;
        changed = true;
      }
    }
    if (!changed) return { policy, sweeps: sweep, converged: true };
  }
  return { policy, sweeps: maxSweeps, converged: false };
}

/**
 * The deals' weights at the start of `street`, each times the chance the earlier streets reach
 * it, by the pot the street starts with: per pot, one weight per strength pair of this street
 * and later cell part.
 */
function weightsAt(game: Game, street: number, weights: Float64Array): Map<number, Float64Array> {
  let reached = new Map([[1, weights]]);
  for (let earlier = 0; earlier < street; earlier++) {
    const next = new Map<number, Float64Array>();
    const width = cellWidth(earlier);
    forEachPath(game, earlier, reached, (pot, path, at, mine, theirs, weight) => {
      if (path.folder !== undefined) return;
      const chance = pathChance(game, earlier, path, mine, theirs);
      if (chance === 0) return;
      const newPot = potAfter(pot, path);
      let out = next.get(newPot);
      if (!out) next.set(newPot, (out = new Float64Array(width)));
      for (let i = 0; i < width; i++) out[i]! += chance * weight[at + i]!;
    });
    reached = next;
  }
  return reached;
}

/**
 * For each of the player's strengths and situations on `street`, the weighted value of each
 * action with the rest of the policy held: the sum, over the deals and paths through that key,
 * of the chance of everything but the player's own choice there, times the path's value.
 */
function actionValues(
  game: Game,
  street: number,
  reached: Map<number, Float64Array>,
): Float64Array {
  // Indexed by `policyIndex(0, strength, situation)`, one street's worth of entries: `improved`
  // reads them there and writes the choice at `policyIndex(street, …)`.
  const values = new Float64Array(policyIndex(1, 0, 0));
  const later = street === STREETS.length - 1 ? showdownValues : streetValues(game, street + 1);
  const width = cellWidth(street);
  const me = playerSeat(game);
  forEachPath(game, street, reached, (pot, path, at, mine, theirs, weight) => {
    let worth: number;
    if (path.folder !== undefined) {
      let total = 0;
      for (let i = 0; i < width; i++) total += weight[at + i]!;
      worth = total * foldValue(game, pot, path);
    } else {
      const after = later(potAfter(pot, path));
      worth = 0;
      for (let i = 0; i < width; i++) worth += weight[at + i]! * after[i]!;
    }
    if (worth === 0) return;
    path.steps.forEach((step, j) => {
      if (step.seat !== me) return;
      const chance = pathChance(game, street, path, mine, theirs, j);
      if (chance === 0) return;
      // Where a raise is not possible its chance is a call's, so it earns what a call earns.
      const key = policyIndex(0, mine, step.situation);
      for (const action of step.actions) values[key + action]! += chance * worth;
    });
  });
  return values;
}

/**
 * `policy` with each reached key of `street` switched to its best action, or undefined when none
 * gains. `values` holds one street of action values, indexed as `policyIndex(0, …)`; a key no
 * deal reaches has none and keeps its chances.
 */
export function improved(policy: Policy, street: number, values: Float64Array): Policy | undefined {
  let next: Policy | undefined;
  for (let key = 0; key < values.length; key += MAX_ACTIONS) {
    const situation = SITUATIONS[(key / MAX_ACTIONS) % SITUATIONS.length]!;
    const worth = Array.from(values.subarray(key, key + ACTIONS[situation].length));
    const scale = Math.max(...worth.map(Math.abs));
    if (scale === 0) continue;
    const at = policyIndex(street, 0, 0) + key;
    const held = worth.reduce((sum, w, a) => sum + w * policy[at + a]!, 0);
    const best = worth.indexOf(Math.max(...worth));
    if (worth[best]! - held <= TIE * scale) continue;
    next ??= policy.slice();
    for (let a = 0; a < MAX_ACTIONS; a++) next[at + a] = a === best ? 1 : 0;
  }
  return next;
}

/**
 * Calls `each` for every pot reached at `street`, strength pair and path, with the pair's
 * weights (`weight` from `at`, `cellWidth(street)` of them).
 */
function forEachPath(
  game: Game,
  street: number,
  reached: Map<number, Float64Array>,
  each: (
    pot: number,
    path: StreetPath,
    at: number,
    mine: number,
    theirs: number,
    weight: Float64Array,
  ) => void,
) {
  for (const [pot, weight] of reached) {
    forEachStreetPath(game, street, pot, (path, at, mine, theirs) =>
      each(pot, path, at, mine, theirs, weight),
    );
  }
}
