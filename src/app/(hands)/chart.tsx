import { useDLE } from '@data-client/react';
import { Pressable, Text, Tooltip } from '@reactive/silk-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CHART, handName, type Hand } from '../../hands/cards';
import { categorize } from '../../hands/categorize';
import { parsePick, pickCards, pickedHand } from '../../hands/pick';
import { TIERS, type Tier } from '../../hands/tiers';
import { FannedCards } from '../../hands/ui/FannedCards';
import { TIER_LABEL, TierChip } from '../../hands/ui/TierChip';
import { VerdictPanel } from '../../hands/ui/VerdictPanel';
import { DEFAULT_PLAYERS, type PlayerCount } from '../../players/players';
import { getSettings } from '../../resources/Settings';
import { useBrand, type BrandName } from '../../theme/useBrand';
import { useHydrated } from '../../theme/useHydrated';
import { InfoIcon } from '../../ui/icons';

const CELL: Record<Tier, readonly [BrandName, BrandName]> = {
  play: ['chipPlay', 'inkOnPlay'],
  mid: ['chipMid', 'inkOnMid'],
  junk: ['chipJunk', 'inkOnJunk'],
};

/** Chart: all 169 starting hands coloured by tier; tap one to see why. */
export default function Chart() {
  const brand = useBrand();
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ hand?: string }>();
  const { data } = useDLE(getSettings);
  const players = data?.players ?? DEFAULT_PLAYERS;
  const pick = parsePick(hydrated ? params.hand : undefined);
  const chosen = pickedHand(pick);
  const chosenName = chosen && handName(chosen);

  return (
    <>
      <View style={styles.legend}>
        {TIERS.map((tier) => (
          <View key={tier} style={styles.legendItem}>
            <TierChip tier={tier} size={22} />
            <Text role="label" style={{ color: brand('text') }}>
              {TIER_LABEL[tier]}
            </Text>
          </View>
        ))}
        <Tooltip.Root>
          <Tooltip.Trigger style={styles.info}>
            <InfoIcon color={brand('muted')} />
          </Tooltip.Trigger>
          <Tooltip.Content side="bottom" align="end">
            Pairs run down the diagonal. Same-suit hands (s) sit above it, different-suit hands (o)
            below.
          </Tooltip.Content>
        </Tooltip.Root>
      </View>
      <View aria-label="All 169 starting hands" style={styles.grid}>
        {CHART.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((hand) => (
              <Cell
                key={handName(hand)}
                hand={hand}
                players={players}
                chosen={handName(hand) === chosenName}
                onPress={() => router.setParams({ hand: handName(hand) })}
              />
            ))}
          </View>
        ))}
      </View>
      {chosen && (
        <VerdictPanel
          verdict={categorize(chosen, players)}
          players={players}
          chip={44}
          title={chosenName}
          lead={<FannedCards cards={pickCards(pick)} width={44} />}
        />
      )}
    </>
  );
}

interface CellProps {
  readonly hand: Hand;
  readonly players: PlayerCount;
  readonly chosen: boolean;
  readonly onPress: () => void;
}

function Cell({ hand, players, chosen, onPress }: CellProps) {
  const brand = useBrand();
  const { tier } = categorize(hand, players);
  const [fill, ink] = CELL[tier];
  const name = handName(hand);
  return (
    <Pressable
      role="button"
      aria-label={`${name}, ${TIER_LABEL[tier]}`}
      aria-pressed={chosen}
      onPress={onPress}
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
  legend: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  info: { marginLeft: 'auto', padding: 6 },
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
