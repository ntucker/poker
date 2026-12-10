import { Pressable, Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../theme/useBrand';

export interface Segment<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedProps<T extends string> {
  readonly segments: readonly Segment<T>[];
  readonly value: T | undefined;
  readonly onChange: (value: T) => void;
  /** What the choice is, for screen readers. */
  readonly label: string;
  readonly disabled?: boolean;
  /** `tab` when each segment shows a different view. */
  readonly role?: 'radio' | 'tab';
}

/** A row of options in a felt track; the chosen one is filled with the accent. */
export function Segmented<T extends string>({
  segments,
  value,
  onChange,
  label,
  disabled = false,
  role = 'radio',
}: SegmentedProps<T>) {
  const brand = useBrand();
  return (
    <View
      role={role === 'tab' ? 'tablist' : 'radiogroup'}
      aria-label={label}
      style={[
        styles.track,
        { backgroundColor: brand('felt'), borderColor: brand('line') },
        disabled && styles.disabled,
      ]}
    >
      {segments.map((segment) => {
        const chosen = segment.value === value;
        return (
          <Pressable
            key={segment.value}
            role={role}
            aria-selected={role === 'tab' ? chosen : undefined}
            aria-checked={role === 'radio' ? chosen : undefined}
            disabled={disabled}
            onPress={() => onChange(segment.value)}
            style={[styles.segment, chosen && { backgroundColor: brand('accent') }]}
          >
            <Text
              role="label"
              style={[styles.text, { color: chosen ? brand('onAccent') : brand('muted') }]}
            >
              {segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: 9999, borderWidth: 1 },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontWeight: '600', fontSize: 14 },
  disabled: { opacity: 0.45 },
});
