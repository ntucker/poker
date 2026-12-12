import { Pressable, Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { CHIP_COLORS } from '../../ui/Chip';
import { CHART, handKey, type Hand } from '../cards';
import { tierOf, type Tier, type TierOptions } from '../tiers';
import { TIER_LABEL } from './TierChip';

export interface ChartGridProps {
  readonly options: TierOptions;
  readonly chosen: Hand | undefined;
  readonly onSelect: (hand: Hand) => void;
}

/**
 * All 169 starting hands in the 13 by 13 grid, coloured by tier. The one place
 * a hand is written as a code ("T9s"): two cards don't fit in a cell.
 */
export function ChartGrid({ options, chosen, onSelect }: ChartGridProps) {
  const chosenKey = chosen && handKey(chosen);
  return (
    <View aria-label="All 169 starting hands" style={styles.grid}>
      {CHART.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((hand) => {
            const key = handKey(hand);
            return (
              <Cell
                key={key}
                hand={hand}
                tier={tierOf(hand, options)}
                chosen={key === chosenKey}
                onSelect={onSelect}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

interface CellProps {
  readonly hand: Hand;
  readonly tier: Tier;
  readonly chosen: boolean;
  readonly onSelect: (hand: Hand) => void;
}

function Cell({ hand, tier, chosen, onSelect }: CellProps) {
  const brand = useBrand();
  const [fill, ink] = CHIP_COLORS[tier];
  const name = handKey(hand);
  return (
    <Pressable
      role="button"
      aria-label={`${name}, ${TIER_LABEL[tier]}`}
      aria-pressed={chosen}
      onPress={() => onSelect(hand)}
      style={[
        styles.cell,
        { backgroundColor: brand(fill) },
        chosen && { outlineColor: brand('text'), outlineWidth: 2, outlineStyle: 'solid' },
      ]}
    >
      <Text style={[styles.cellText, { color: brand(ink) }]}>{name}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 2 },
  row: { flexDirection: 'row', gap: 2 },
  cell: {
    flex: 1,
    height: 25,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: { fontSize: 9, fontWeight: '600' },
});
