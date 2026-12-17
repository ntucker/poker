import { useDLE } from '@data-client/react';
import { Text, Tooltip } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Hand } from '../../hands/cards';
import { categorize } from '../../hands/categorize';
import { handParam, parsePick, pickedHand } from '../../hands/pick';
import { TIERS } from '../../hands/tiers';
import { ChartGrid } from '../../hands/ui/ChartGrid';
import { HandCards } from '../../hands/ui/HandCards';
import { useSearchParam } from '../../navigation/useSearchParam';
import { TIER_LABEL, TierChip } from '../../hands/ui/TierChip';
import { VerdictPanel } from '../../hands/ui/VerdictPanel';
import { DEFAULT_SETTINGS, getSettings } from '../../resources/Settings';
import { useBrand } from '../../theme/useBrand';
import { InfoIcon } from '../../ui/icons';

/** Chart: all 169 starting hands coloured by tier; tap one to see why. */
export default function Chart() {
  const brand = useBrand();
  const router = useRouter();
  const { data } = useDLE(getSettings);
  const options = data ?? DEFAULT_SETTINGS;
  const pick = parsePick(useSearchParam('hand'));
  const select = (hand: Hand) => router.setParams({ hand: handParam(hand) });
  const chosen = pickedHand(pick);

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
      <ChartGrid options={options} chosen={chosen} onSelect={select} />
      {chosen && (
        <VerdictPanel
          verdict={categorize(chosen, options)}
          chip={44}
          lead={<HandCards hand={chosen} size="panel" />}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  info: { marginLeft: 'auto', padding: 6 },
});
