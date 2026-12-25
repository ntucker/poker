import { Segmented } from '../../ui/Segmented';
import { STREETS, type Street } from '../hand';

const LABEL: Record<Street, string> = {
  preflop: 'Pre-flop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
};

const SEGMENTS = STREETS.map((street) => ({ value: street, label: LABEL[street] }));

export interface StreetRowProps {
  readonly street: Street;
  /** Whether the walk moves the row: then it can't be tapped. */
  readonly walked: boolean;
  readonly onChange: (street: Street) => void;
}

/**
 * Where the hand is: Pre-flop, Flop, Turn, River, the current street lit. While a hand is walked
 * the walk moves it; otherwise a tap on it picks the street to answer.
 */
export function StreetRow({ street, walked, onChange }: StreetRowProps) {
  return (
    <Segmented
      role="tab"
      label="Where the hand is"
      value={street}
      onChange={onChange}
      disabled={walked}
      segments={SEGMENTS}
    />
  );
}
