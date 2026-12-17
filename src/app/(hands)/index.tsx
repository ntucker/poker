import { useDLE } from '@data-client/react';
import { Pressable, Text } from '@reactive/silk-native';
import { Link } from 'expo-router';
import { StyleSheet } from 'react-native';

import { categorize } from '../../hands/categorize';
import { handParam, pickCards, pickedHand, withoutCard } from '../../hands/pick';
import { HandCards } from '../../hands/ui/HandCards';
import { HandPicker } from '../../hands/ui/HandPicker';
import { usePickParam } from '../../hands/ui/usePickParam';
import { VerdictPanel } from '../../hands/ui/VerdictPanel';
import { DEFAULT_SETTINGS, getSettings } from '../../resources/Settings';
import { useBrand } from '../../theme/useBrand';
import { SectionLabel } from '../../ui/SectionLabel';

/** Lookup: pick two ranks and whether they share a suit, and see the tier at once. */
export default function Lookup() {
  const brand = useBrand();
  const [pick, setPick] = usePickParam();
  const { data } = useDLE(getSettings);
  const options = data ?? DEFAULT_SETTINGS;
  const hand = pickedHand(pick);

  return (
    <>
      <HandCards
        cards={pickCards(pick)}
        size="deal"
        onRemove={(i) => setPick(withoutCard(pick, i))}
      />
      {hand && (
        <VerdictPanel verdict={categorize(hand, options)}>
          <Link href={{ pathname: '/table', params: { hand: handParam(hand) } }} asChild>
            <Pressable role="link" style={styles.table}>
              <Text style={[styles.tableText, { color: brand('accent') }]}>
                When do I play this?
              </Text>
            </Pressable>
          </Link>
        </VerdictPanel>
      )}
      <SectionLabel>Pick two cards</SectionLabel>
      <HandPicker pick={pick} onChange={setPick} />
    </>
  );
}

const styles = StyleSheet.create({
  table: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  tableText: { fontWeight: '600' },
});
