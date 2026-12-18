import type { Decision, Wording } from '../../decision/decision';
import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import { rowWords } from '../../decision/ui/rowWords';
import { BLUFFS_BIG, type BluffsBigLevel } from '../../opponents/traits';
import { BLUFFS_BIG_WORDS } from '../../opponents/ui/traitWords';
import { upToPotStep } from '../../outs/price';
import { POT_MEANS } from '../../outs/ui/quickWording';
import { potFlipWords, potRowWords } from '../../outs/ui/handWording';
import { seatName } from '../../table/ui/seatName';
import type { FacingBetFactorId, FacingBetInput } from '../decide';
import type { NoAdvice } from '../spot';
import { BLUFF_POOL, BLUFF_SHARE, MAX_MULTIPLE, VALUE_SHARE } from '../range';

/**
 * The pot multiple needed, as words read: whole calls, half rounding up. The 1e-9 keeps float
 * error from moving a value that sits on a half, so a 40% win chance (exactly 1.5) reads 2.
 */
export function roundedMultiple(needed: number): number {
  return Math.floor(needed + 0.5 + 1e-9);
}

/**
 * Where the answer lands before the player enters the pot: the pot that calls, worded as an
 * estimate, or that no pot does. The estimate never reads below the exact break-even, where the
 * answer would still be fold: 1.2 reads 1.5, not 1.
 */
export function neededWords(needed: number): string {
  if (needed === Infinity) return `Fold: no pot up to ${MAX_MULTIPLE}× your call pays for it.`;
  // A pot holds at least the call, so a call that needs no more always pays.
  if (needed <= 1) return 'Call: any pot pays for it.';
  const rounded = roundedMultiple(needed);
  const shown = rounded >= needed ? rounded : upToPotStep(needed);
  return `Call when the pot is about ${shown}× your call or more.`;
}

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** The bettor by seat once known, else "the bettor". */
function bettorName(bettor: number | undefined): string {
  return bettor === undefined ? 'the bettor' : seatName(bettor).toLowerCase();
}

/**
 * The words for a bet on the river. The bettor's habit leads: rows say how often they are
 * assumed to bluff and the pot the player entered; lines say which of those flips the answer.
 */
export function facingBetWording(
  bettor: number | undefined,
): Wording<FacingBetInput, FacingBetFactorId> {
  const who = bettorName(bettor);
  const habit = (level: BluffsBigLevel) => `${who} ${BLUFFS_BIG_WORDS.phrase[level]}`;
  return {
    verdict(decision) {
      return ACTION_LABEL[decision.verdict.action];
    },
    factor(result) {
      return result.factor.id === 'potMultiple'
        ? potRowWords(result.value as number)
        : rowWords(habit(result.value as BluffsBigLevel), result.assumed);
    },
    flip(result, flip) {
      const action = ACTION_LABEL[flip.verdict.action];
      if (result.factor.id === BLUFFS_BIG.id) {
        return `${action} if ${habit(flip.value as BluffsBigLevel)}`;
      }
      return potFlipWords(flip.verdict.action, flip.value as number);
    },
    detail(decision) {
      return `${winWords(decision)} ${rangeWords(decision)} ${POT_MEANS}`;
    },
  };
}

function winWords(decision: Decision<FacingBetInput, FacingBetFactorId>): string {
  const fact = (id: string) => decision.detail.find((f) => f.id === id)!.value;
  const needed = fact('needed');
  const breakEven =
    needed > MAX_MULTIPLE
      ? `It would take a pot of ${needed.toFixed(1)}× your call; past ${MAX_MULTIPLE}× the answer is fold.`
      : `A call breaks even when the pot is ${needed.toFixed(2)}× your call.`;
  return `You win ${percent(fact('winChance'))} against their bets. ${breakEven}`;
}

/** How the range behind a big bet is built, at the level the answer used. */
function rangeWords(decision: Decision<FacingBetInput, FacingBetFactorId>): string {
  const level = decision.factors.find((r) => r.factor.id === BLUFFS_BIG.id)!
    .value as BluffsBigLevel;
  return (
    `Their bets are the strongest ${percent(VALUE_SHARE)} of the hands they could hold, plus ` +
    `bluffs from the weakest ${percent(BLUFF_POOL)} making ${percent(BLUFF_SHARE[level])} of bets.`
  );
}

/**
 * The one line for a turn after the flop with no answer yet: what it lacks, so no turn looks
 * missed.
 */
export const NO_ADVICE_WORDS: Record<NoAdvice, string> = {
  betFirst: 'No advice yet for betting first.',
  flopOrTurnBet: 'No advice yet for a bet on the flop or turn.',
  morePlayers: 'No advice with more players in: it covers a bet when only you two are left.',
  smallBet: 'No advice for a bet of half the pot or less: it covers a bigger bet.',
  raise: 'No advice yet facing a raise on the river.',
};
