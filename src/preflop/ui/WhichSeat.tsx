import { Button, Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { seatName } from '../../table/ui/seatName';
import { useBrand } from '../../theme/useBrand';

export interface WhichSeatProps {
  /** The seats that act before the player: one of them raised. */
  readonly seats: readonly number[];
  readonly chosen?: number;
  readonly onChange: (seat: number) => void;
}

/** "Which seat raised?" after a one-tap raise, so the answer reads how that player plays. */
export function WhichSeat({ seats, chosen, onChange }: WhichSeatProps) {
  const brand = useBrand();
  return (
    <View style={[styles.ask, { borderTopColor: brand('line') }]}>
      <Text role="bodySm" style={{ color: brand('text') }}>
        Which seat raised?
      </Text>
      <View role="radiogroup" aria-label="Which seat raised" style={styles.seats}>
        {seats.map((seat) => (
          <Button
            key={seat}
            role="radio"
            aria-checked={seat === chosen}
            variant={seat === chosen ? 'solid' : 'outline'}
            size="sm"
            onPress={() => onChange(seat)}
            style={styles.seat}
          >
            {seatName(seat)}
          </Button>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ask: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 6 },
  seats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  seat: { minHeight: 44 },
});
