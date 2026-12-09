import { Text } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PlayerCount } from '../../players/players';
import { useBrand } from '../../theme/useBrand';
import { Felt } from '../../ui/Felt';
import type { Verdict } from '../categorize';
import { TIER_LABEL, TierChip } from './TierChip';

export interface VerdictPanelProps {
  readonly verdict: Verdict;
  readonly players: PlayerCount;
  /** Overrides the big word next to the chip, as practice does with "Correct". */
  readonly title?: string;
  /** Size of the chip; the type scales with it. */
  readonly chip?: number;
  /** Drawn before the chip, such as the hand's cards. */
  readonly lead?: ReactNode;
  readonly children?: ReactNode;
}

/** The answer for one hand, laid on felt: its tier chip, its kind and the reason. */
export function VerdictPanel({
  verdict,
  players,
  title,
  chip = 84,
  lead,
  children,
}: VerdictPanelProps) {
  const brand = useBrand();
  const big = chip >= 64;
  return (
    <Felt>
      <View style={styles.top}>
        {lead}
        <TierChip tier={verdict.tier} size={chip} />
        <View style={styles.words}>
          <Text
            style={[styles.title, { color: brand('text'), fontSize: big ? 30 : 22 }]}
            aria-live="polite"
          >
            {title ?? TIER_LABEL[verdict.tier]}
          </Text>
          <Text role="bodySm" style={{ color: brand('muted') }}>
            {verdict.kind.label}, {players} players
          </Text>
        </View>
      </View>
      <Text role="body" style={{ color: brand('text') }}>
        {verdict.kind.reason}.
      </Text>
      {children}
    </Felt>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, gap: 4, minWidth: 0 },
  title: { fontWeight: '800', lineHeight: undefined },
});
