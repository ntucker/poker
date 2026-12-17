import type { Action } from '../decision';

/**
 * Each action as a word, on its chip and in answers; the owner chose words over icons for these.
 * Kept apart from the chip so wording that uses it carries no drawing code.
 */
export const ACTION_LABEL: Record<Action, string> = {
  fold: 'Fold',
  check: 'Check',
  call: 'Call',
  bet: 'Bet',
  raise: 'Raise',
};
