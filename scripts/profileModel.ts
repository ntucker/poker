/**
 * What `scripts/calibrate.ts`, `scripts/calls.ts` and the profile report share: pricing a caller
 * hand against a range from the working table (part 3, "Which piece makes which table"), and
 * the calls table and table counts of a candidate profile.
 */
import { handKey, HANDS } from '../src/hands/cards';
import { headsUpShare } from '../src/hands/math/headsUp';
import {
  CALL_VALUES,
  callsTableOf,
  type CallsTable,
  type RangeValues,
} from '../src/opponents/calls';
import { CALIBRATION } from '../src/opponents/math/calibration';
import type { WorkingTable } from '../src/opponents/math/afterFlop';
import { runTable, type TableCounts } from '../src/opponents/math/tableSim';
import type { PerHand, Profile } from '../src/opponents/profile';
import { pairWeight } from '../src/opponents/range';

/**
 * Every caller hand's values against a range (`RangeValues`): the all-in share from
 * headsup.json, then the working table's games, each averaged over the range's hands by
 * `pairWeight`. The working table's game order is `CALL_VALUES`'s.
 */
export function workingPricer(working: WorkingTable): (range: PerHand) => RangeValues {
  const games = working.games.length;
  if (CALL_VALUES !== 1 + games) throw new Error('the working table has another layout');
  const values = new Float32Array(HANDS.length * HANDS.length * games);
  HANDS.forEach((caller, c) => {
    HANDS.forEach((raiser, r) => {
      values.set(
        working.values[handKey(caller)]![handKey(raiser)]!,
        (c * HANDS.length + r) * games,
      );
    });
  });
  return (range) => {
    const out = new Float32Array(HANDS.length * CALL_VALUES);
    HANDS.forEach((caller, c) => {
      const sums = new Float64Array(CALL_VALUES);
      let weight = 0;
      HANDS.forEach((raiser, r) => {
        const w = pairWeight(range, c, r);
        if (w === 0) return;
        weight += w;
        sums[0]! += w * headsUpShare(caller, raiser);
        const at = (c * HANDS.length + r) * games;
        for (let g = 0; g < games; g++) sums[1 + g]! += w * values[at + g]!;
      });
      for (let v = 0; v < CALL_VALUES; v++) out[c * CALL_VALUES + v] = sums[v]! / weight;
    });
    return out;
  };
}

/** A candidate profile's calls table and its counts at the calibration table. */
export function measureProfile(
  profile: Profile,
  price: (range: PerHand) => RangeValues,
  players: number = CALIBRATION.players,
): { calls: CallsTable; counts: TableCounts } {
  const calls = callsTableOf(profile, price, '');
  const counts = runTable(profile, calls, {
    players,
    tables: CALIBRATION.tables,
    seed: CALIBRATION.seed,
  });
  return { calls, counts };
}
