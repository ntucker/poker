import { useController } from '@data-client/react';
import { Button } from '@reactive/silk-native';
import { StyleSheet } from 'react-native';

import { EMPTY_PICK, pickCards, withoutCard } from '../../hands/pick';
import { HandCards } from '../../hands/ui/HandCards';
import { HandPicker } from '../../hands/ui/HandPicker';
import { usePickParam } from '../../hands/ui/usePickParam';
import { newHand } from '../../resources/TableSession';
import { SeatedTable } from '../../table/ui/SeatedTable';
import { useTable } from '../../table/ui/useTable';
import { SectionLabel } from '../../ui/SectionLabel';

/** The hand being played: the table with the dealer button, and the player's two cards. */
export default function TableScreen() {
  const ctrl = useController();
  const { table, ready } = useTable();
  const [pick, setPick] = usePickParam();
  // The one place the cards are cleared, once the button has moved on. Moving the button by
  // hand clears only the actions, since the cards were dealt all the same.
  const startNewHand = async () => {
    await ctrl.fetch(newHand);
    setPick(EMPTY_PICK);
  };
  return (
    <>
      <SeatedTable table={table} ready={ready}>
        <HandCards
          cards={pickCards(pick)}
          size="panel"
          onRemove={(i) => setPick(withoutCard(pick, i))}
        />
      </SeatedTable>
      <Button variant="soft" disabled={!ready} onPress={startNewHand} style={styles.newHand}>
        New hand
      </Button>
      <SectionLabel>Your cards</SectionLabel>
      <HandPicker pick={pick} onChange={setPick} />
    </>
  );
}

const styles = StyleSheet.create({
  newHand: { alignSelf: 'center' },
});
