import { useDLE } from '@data-client/react';
import { Text } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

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
import { HandCards } from '../../hands/ui/HandCards';
import { RankPad } from '../../hands/ui/RankPad';
import { useSearchParam } from '../../navigation/useSearchParam';
import { VerdictPanel } from '../../hands/ui/VerdictPanel';
import { DEFAULT_SETTINGS, getSettings } from '../../resources/Settings';
import { useBrand } from '../../theme/useBrand';
import { ComingSoon } from '../../ui/ComingSoon';
import { Segmented } from '../../ui/Segmented';
import { SectionLabel } from '../../ui/SectionLabel';

/** Lookup: pick two ranks and whether they share a suit, and see the tier at once. */
export default function Lookup() {
  const brand = useBrand();
  const router = useRouter();
  const pick = parsePick(useSearchParam('hand'));
  const { data } = useDLE(getSettings);
  const options = data ?? DEFAULT_SETTINGS;
  const hand = pickedHand(pick);
  const pair = hand !== undefined && hand.high === hand.low;
  const set = (next: Pick) => router.setParams({ hand: formatPick(next) || undefined });

  return (
    <>
      <HandCards cards={pickCards(pick)} size="deal" onRemove={(i) => set(withoutCard(pick, i))} />
      {hand && (
        <VerdictPanel verdict={categorize(hand, options)}>
          <ComingSoon
            label="When do I play this?"
            feature="the pre-flop advisor"
            style={styles.later}
            pressStyle={styles.laterButton}
          >
            <Text style={[styles.laterText, { color: brand('accent') }]}>When do I play this?</Text>
          </ComingSoon>
        </VerdictPanel>
      )}
      <SectionLabel>Pick two cards</SectionLabel>
      <RankPad
        picked={(rank) => pick.ranks.includes(rank)}
        onPick={(rank) => set(withRank(pick, rank))}
      />
      <Segmented
        label="Suits"
        segments={[
          { value: 'suited', label: 'Same suit' },
          { value: 'offsuit', label: 'Different suits' },
        ]}
        // A pair is always two suits, so it shows that, fixed.
        value={pair || !pick.suited ? 'offsuit' : 'suited'}
        disabled={pair}
        onChange={(value) => set({ ...pick, suited: value === 'suited' })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  later: { alignSelf: 'flex-start' },
  laterText: { fontWeight: '600' },
  laterButton: { minHeight: 44, justifyContent: 'center', opacity: 0.6 },
});
