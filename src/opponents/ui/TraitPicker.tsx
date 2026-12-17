import { Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { Segmented } from '../../ui/Segmented';
import type { TraitWords } from './traitWords';

export interface TraitPickerProps<Level extends string> {
  readonly words: TraitWords<Level>;
  /** The level the player set; none while the trait is not set. */
  readonly value: Level | undefined;
  /** A tap on the level already set clears it, back to the one assumed. */
  readonly onChange: (level: Level | undefined) => void;
}

/** One trait of a seat, in three levels; the one assumed while it is not set is marked. */
export function TraitPicker<Level extends string>({
  words,
  value,
  onChange,
}: TraitPickerProps<Level>) {
  const brand = useBrand();
  const { trait } = words;
  return (
    <View style={styles.trait}>
      <Text role="body" style={[styles.question, { color: brand('text') }]}>
        {words.question}
      </Text>
      <Segmented
        label={words.question}
        value={value}
        onChange={(level) => onChange(level === value ? undefined : level)}
        segments={trait.levels.map((level) => ({
          value: level,
          label: words.label[level],
          note: value === undefined && level === trait.fallback ? 'assumed' : undefined,
        }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  trait: { gap: 6 },
  question: { fontWeight: '600' },
});
