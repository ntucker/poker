import { Segmented } from '../../ui/Segmented';
import { ONE_TAPS, type OneTap } from '../tap';

const TAP_WORDS: Record<OneTap, readonly [label: string, note: string]> = {
  unopened: ['Nobody in', 'all folded'],
  callers: ['Callers', 'no raise yet'],
  raise: ['A raise', 'one, any size'],
};

export interface SituationButtonsProps {
  readonly value: OneTap | undefined;
  readonly onChange: (tap: OneTap) => void;
  /** Whether each tap can happen in the player's seat; one that can't is shown disabled. */
  readonly can: (tap: OneTap) => boolean;
}

/** "What happened before you?" in one tap: nobody came in, only callers, or a raise. */
export function SituationButtons({ value, onChange, can }: SituationButtonsProps) {
  return (
    <Segmented
      label="What happened before you"
      value={value}
      onChange={onChange}
      segments={ONE_TAPS.map((tap) => {
        const [label, note] = TAP_WORDS[tap];
        return { value: tap, label, note, disabled: !can(tap) };
      })}
    />
  );
}
