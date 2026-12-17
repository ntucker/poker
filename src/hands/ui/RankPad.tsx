import { Pressable, Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { Segmented } from '../../ui/Segmented';
import { RANKS, rankText, type Rank } from '../cards';
import { pickedHand, withRank, type Pick } from '../pick';

/** The pad's two rows: A to 8, then 7 to 2. */
const ROWS = [RANKS.slice(0, 7), RANKS.slice(7)];

export interface RankPadProps {
  readonly pick: Pick;
  readonly onChange: (pick: Pick) => void;
}

/** Pick a starting hand: two taps on the ranks, then same suit or not. */
export function RankPad({ pick, onChange }: RankPadProps) {
  const hand = pickedHand(pick);
  const pair = hand !== undefined && hand.high === hand.low;
  return (
    <>
      <View style={styles.pad}>
        {ROWS.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((rank) => (
              <RankKey
                key={rank}
                rank={rank}
                picked={pick.ranks.includes(rank)}
                onPress={() => onChange(withRank(pick, rank))}
              />
            ))}
            {row.length < 7 && <View style={styles.key} />}
          </View>
        ))}
      </View>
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

function RankKey({ rank, picked, onPress }: { rank: Rank; picked: boolean; onPress: () => void }) {
  const brand = useBrand();
  return (
    <Pressable
      role="button"
      aria-label={rankText(rank)}
      aria-pressed={picked}
      onPress={onPress}
      style={[
        styles.key,
        styles.keyBox,
        { borderColor: picked ? brand('accent') : brand('line') },
        picked && { backgroundColor: brand('accent') },
      ]}
    >
      <Text style={[styles.keyText, { color: picked ? brand('onAccent') : brand('text') }]}>
        {rank}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  key: { flex: 1, height: 44 },
  keyBox: { borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontWeight: '700', fontSize: 17 },
});
