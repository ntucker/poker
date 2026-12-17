import { Chip, type ChipColor } from '../../ui/Chip';
import type { Action } from '../decision';

/** Each action as a word on its chip; the owner chose words over icons for these. */
export const ACTION_LABEL: Record<Action, string> = {
  fold: 'Fold',
  check: 'Check',
  call: 'Call',
  bet: 'Bet',
  raise: 'Raise',
};

/** Folding wears the junk chip, staying in the play chip, and putting chips in the raise chip. */
const ACTION_COLOR: Record<Action, ChipColor> = {
  fold: 'junk',
  check: 'play',
  call: 'play',
  bet: 'raise',
  raise: 'raise',
};

/** What to do, as a chip with the action printed on it. */
export function ActionChip({ action, size }: { action: Action; size: number }) {
  return <Chip color={ACTION_COLOR[action]} size={size} label={ACTION_LABEL[action]} />;
}
