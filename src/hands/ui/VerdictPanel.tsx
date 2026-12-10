import { Text, Tooltip } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PlayerCount } from '../../players/players';
import { useBrand } from '../../theme/useBrand';
import { Felt } from '../../ui/Felt';
import { InfoIcon } from '../../ui/icons';
import type { Verdict } from '../categorize';
import { SIMULATED_DEALS } from '../math/winRate';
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
      <View style={styles.odds}>
        <Text role="bodySm" style={[styles.oddsText, { color: brand('muted') }]}>
          Wins {percent(verdict.winRate)} of pots, against an even share of {percent(1 / players)}
        </Text>
        <Tooltip.Root>
          <Tooltip.Trigger style={styles.info} aria-label="About the win rate">
            <InfoIcon color={brand('muted')} size={16} />
          </Tooltip.Trigger>
          <Tooltip.Content side="top" align="end">
            How often this hand wins if every player stays to the end, from{' '}
            {SIMULATED_DEALS.toLocaleString('en-US')} simulated deals. An average hand wins the even
            share. The tier also counts how well the hand plays: pairs and suited cards win big pots
            when they hit.
          </Tooltip.Content>
        </Tooltip.Root>
      </View>
      {children}
    </Felt>
  );
}

/** 0.3483 as 34.8%. */
function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}

const styles = StyleSheet.create({
  odds: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  oddsText: { flexShrink: 1 },
  info: { padding: 4 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, gap: 4, minWidth: 0 },
  title: { fontWeight: '800', lineHeight: undefined },
});
