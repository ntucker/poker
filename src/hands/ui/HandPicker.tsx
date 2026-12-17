import { Segmented } from '../../ui/Segmented';
import { pickedHand, withRank, type Pick } from '../pick';
import { RankPad } from './RankPad';

export interface HandPickerProps {
  readonly pick: Pick;
  readonly onChange: (pick: Pick) => void;
}

/** Pick a starting hand: two taps on the ranks, then same suit or not. */
export function HandPicker({ pick, onChange }: HandPickerProps) {
  const hand = pickedHand(pick);
  const pair = hand !== undefined && hand.high === hand.low;
  return (
    <>
      <RankPad
        picked={(rank) => pick.ranks.includes(rank)}
        onPick={(rank) => onChange(withRank(pick, rank))}
      />
      <Segmented
        label="Suits"
        segments={[
          { value: 'suited', label: 'Same suit' },
          { value: 'offsuit', label: 'Different suits' },
        ]}
        // A pair is always two suits, so it shows that, fixed.
        value={pair || !pick.suited ? 'offsuit' : 'suited'}
        disabled={pair}
        onChange={(value) => onChange({ ...pick, suited: value === 'suited' })}
      />
    </>
  );
}
