/**
 * The player's multiway policy: the best response to the opponents' policies over a set of
 * sampled deals, as `bestResponse.ts` finds it heads-up, with sampled play in place of the exact
 * tree.
 *
 * Every deal fixes the random number each seat acts on (`decisionNumber`), so the deals define
 * one fixed objective. Each sweep improves the policy street by street, river first: for every
 * decision the player makes on that street, each other action is played out on the same deal,
 * and every key takes the action worth most summed over the deals that reach it. Sweeps repeat
 * until no key changes.
 *
 * Every key of a street switches at once, against sampled deals, so sweeps can cycle between
 * policies instead of settling; training then keeps the policy worth most of those it saw.
 */
import { bestOf, improved, type Trained, type TrainedFromStarts } from './bestResponse';
import { playDeal, type Decision, type MultiwayDeal, type MultiwayGame } from './multiway';
import { ACTIONS, CALL, FACING_BET, policyIndex, RAISE, SITUATIONS, type Policy } from './policy';
import { STREETS } from './strength';

/** `game` with the player on `policy`, a trained table rather than habits. */
export function withPlayer(game: MultiwayGame, policy: Policy): MultiwayGame {
  const seats = game.seats.slice();
  seats[game.player] = { table: policy, habits: false };
  return { ...game, seats };
}

/** The player's average value per flop pot over `deals`. */
export function averageValue(game: MultiwayGame, deals: readonly MultiwayDeal[]): number {
  let total = 0;
  for (const deal of deals) total += playDeal(game, deal);
  return total / deals.length;
}

/**
 * The best response over `deals` from each of `starts`, keeping the one worth most on them; ties
 * keep the earlier start.
 */
export function multiwayBestOfStarts(
  game: MultiwayGame,
  deals: readonly MultiwayDeal[],
  starts: Readonly<Record<string, Policy>>,
): TrainedFromStarts {
  return bestOf(
    starts,
    (start) => multiwayResponse(withPlayer(game, start), deals),
    (policy) => averageValue(withPlayer(game, policy), deals),
  );
}

/**
 * The best response from the player's seat policy in `game` over `deals`: the fixed point, or when
 * sweeps cycle until `maxSweeps` runs out, the policy worth most of those the sweeps passed.
 */
export function multiwayResponse(
  game: MultiwayGame,
  deals: readonly MultiwayDeal[],
  maxSweeps = 30,
): Trained {
  let policy: Policy = game.seats[game.player]!.table.slice();
  let best = { policy, value: averageValue(game, deals) };
  for (let sweep = 1; sweep <= maxSweeps; sweep++) {
    let changed = false;
    for (let street = STREETS.length - 1; street >= 0; street--) {
      const values = actionValues(withPlayer(game, policy), street, deals);
      const next = improved(policy, street, values);
      if (next) {
        policy = next;
        changed = true;
      }
    }
    if (!changed) return { policy, sweeps: sweep, converged: true };
    const value = averageValue(withPlayer(game, policy), deals);
    if (value > best.value) best = { policy, value };
  }
  return { policy: best.policy, sweeps: maxSweeps, converged: false };
}

/**
 * For each strength and situation the player meets on `street`, each action's value summed over
 * the deals: the deal played with that one decision changed, the rest of the policy held. Where
 * a raise is not open, its value is a call's, as heads-up.
 */
function actionValues(
  game: MultiwayGame,
  street: number,
  deals: readonly MultiwayDeal[],
): Float64Array {
  const values = new Float64Array(policyIndex(1, 0, 0));
  const decisions: Decision[] = [];
  for (const deal of deals) {
    decisions.length = 0;
    const held = playDeal(game, deal, undefined, (decision) => decisions.push(decision));
    decisions.forEach((decision, at) => {
      if (decision.street !== street) return;
      const key = policyIndex(0, decision.strength, decision.situation);
      const options = ACTIONS[SITUATIONS[decision.situation]!].length;
      const raiseCalls = decision.situation === FACING_BET && !decision.canRaise;
      for (let action = 0; action < options; action++) {
        if (raiseCalls && action === RAISE) continue;
        const value =
          action === decision.action ? held : playDeal(game, deal, { at, action }, undefined);
        values[key + action]! += value;
        if (raiseCalls && action === CALL) values[key + RAISE]! += value;
      }
    });
  }
  return values;
}
