import { Pressable, Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { ONE_TAPS, type OneTap } from '../tap';

const TAP_WORDS: Record<OneTap, readonly [title: string, note: string]> = {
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
  const brand = useBrand();
  return (
    <View role="radiogroup" aria-label="What happened before you" style={styles.row}>
      {ONE_TAPS.map((tap) => {
        const chosen = tap === value;
        const disabled = !can(tap);
        const ink = brand(chosen ? 'onAccent' : 'text');
        const [title, note] = TAP_WORDS[tap];
        return (
          <Pressable
            key={tap}
            role="radio"
            aria-checked={chosen}
            disabled={disabled}
            onPress={() => onChange(tap)}
            style={[
              styles.key,
              { borderColor: chosen ? brand('accent') : brand('line') },
              chosen && { backgroundColor: brand('accent') },
              disabled && styles.disabled,
            ]}
          >
            <Text style={[styles.title, { color: ink }]}>{title}</Text>
            <Text role="bodySm" style={{ color: ink }}>
              {note}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  key: {
    flex: 1,
    minHeight: 64,
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  title: { fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.45 },
});
