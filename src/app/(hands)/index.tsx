import { useDLE } from '@data-client/react';
import { Pressable, Text, Tooltip } from '@reactive/silk-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { RANKS, type Rank } from '../../hands/cards';
import { categorize } from '../../hands/categorize';
import {
  formatPick,
  parsePick,
  pickCards,
  pickedHand,
  withoutCard,
  withRank,
  type Pick,
} from '../../hands/pick';
import { FannedCards } from '../../hands/ui/FannedCards';
import { VerdictPanel } from '../../hands/ui/VerdictPanel';
import { DEFAULT_PLAYERS } from '../../players/players';
import { getSettings } from '../../resources/Settings';
import { useBrand } from '../../theme/useBrand';
import { useHydrated } from '../../theme/useHydrated';
import { Segmented } from '../../ui/Segmented';

/** The rank pad's two rows: A to 8, then 7 to 2. */
const PAD = [RANKS.slice(0, 7), RANKS.slice(7)];

/** Lookup: pick two ranks and whether they share a suit, and see the tier at once. */
export default function Lookup() {
  const brand = useBrand();
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ hand?: string }>();
  const pick = parsePick(hydrated ? params.hand : undefined);
  const { data } = useDLE(getSettings);
  const players = data?.players ?? DEFAULT_PLAYERS;
  const hand = pickedHand(pick);
  const set = (next: Pick) => router.setParams({ hand: formatPick(next) || undefined });

  return (
    <>
      <FannedCards cards={pickCards(pick)} onRemove={(i) => set(withoutCard(pick, i))} />
      {hand && (
        <VerdictPanel verdict={categorize(hand, players)} players={players}>
          <Tooltip.Root>
            <Tooltip.Trigger style={styles.later}>
              <Pressable disabled style={styles.laterButton}>
                <Text role="label" style={{ color: brand('accent') }}>
                  When do I play this?
                </Text>
              </Pressable>
            </Tooltip.Trigger>
            <Tooltip.Content side="top" align="start">
              Coming soon: the pre-flop advisor
            </Tooltip.Content>
          </Tooltip.Root>
        </VerdictPanel>
      )}
      <Text role="caption" style={[styles.section, { color: brand('muted') }]}>
        Pick two cards
      </Text>
      <View style={styles.pad}>
        {PAD.map((row, r) => (
          <View key={r} style={styles.padRow}>
            {row.map((rank) => (
              <RankKey
                key={rank}
                rank={rank}
                picked={pick.ranks.includes(rank)}
                onPress={() => set(withRank(pick, rank))}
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
        value={pick.suited ? 'suited' : 'offsuit'}
        disabled={pick.ranks.length === 2 && pick.ranks[0] === pick.ranks[1]}
        onChange={(value) => set({ ...pick, suited: value === 'suited' })}
      />
    </>
  );
}

function RankKey({ rank, picked, onPress }: { rank: Rank; picked: boolean; onPress: () => void }) {
  const brand = useBrand();
  return (
    <Pressable
      role="button"
      aria-label={rank === 'T' ? '10' : rank}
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
  later: { alignSelf: 'flex-start' },
  laterButton: { minHeight: 44, justifyContent: 'center', opacity: 0.6 },
  section: { fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase' },
  pad: { gap: 6 },
  padRow: { flexDirection: 'row', gap: 6 },
  key: { flex: 1, height: 44 },
  keyBox: { borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontWeight: '700', fontSize: 17 },
});
