import { Pressable, Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { RANKS, rankText, type Rank } from '../cards';

/** The pad's two rows: A to 8, then 7 to 2. */
const PAD = [RANKS.slice(0, 7), RANKS.slice(7)];

export interface RankPadProps {
  /** Ranks drawn filled with the accent. */
  readonly picked: (rank: Rank) => boolean;
  /** Ranks that can't be picked now; none when left out. */
  readonly disabled?: (rank: Rank) => boolean;
  readonly onPick: (rank: Rank) => void;
}

/** Thirteen rank keys in two rows, for picking cards by rank. */
export function RankPad({ picked, disabled, onPick }: RankPadProps) {
  return (
    <View role="group" aria-label="Rank" style={styles.pad}>
      {PAD.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((rank) => (
            <RankKey
              key={rank}
              rank={rank}
              picked={picked(rank)}
              disabled={disabled?.(rank) ?? false}
              onPress={() => onPick(rank)}
            />
          ))}
          {row.length < 7 && <View style={styles.key} />}
        </View>
      ))}
    </View>
  );
}

interface RankKeyProps {
  readonly rank: Rank;
  readonly picked: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}

function RankKey({ rank, picked, disabled, onPress }: RankKeyProps) {
  const brand = useBrand();
  return (
    <Pressable
      role="button"
      aria-label={rankText(rank)}
      aria-pressed={picked}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.key,
        styles.box,
        { borderColor: picked ? brand('accent') : brand('line') },
        picked && { backgroundColor: brand('accent') },
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.text, { color: picked ? brand('onAccent') : brand('text') }]}>
        {rank}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  key: { flex: 1, height: 44 },
  box: { borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  text: { fontWeight: '700', fontSize: 17 },
  disabled: { opacity: 0.35 },
});
