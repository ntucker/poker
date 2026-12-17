import { useController } from '@data-client/react';
import { Button } from '@reactive/silk-native';
import { StyleSheet } from 'react-native';

import { EMPTY_PICK, pickCards, withoutCard } from '../../hands/pick';
import { HandCards } from '../../hands/ui/HandCards';
import { RankPad } from '../../hands/ui/RankPad';
import { usePickParam } from '../../hands/ui/usePickParam';
import { newHand } from '../../resources/TableSession';
import { SeatedTable } from '../../table/ui/SeatedTable';
import { SectionLabel } from '../../ui/SectionLabel';

/** The hand being played: the table with the dealer button, and the player's two cards. */
export default function TableScreen() {
  const ctrl = useController();
  const [pick, setPick] = usePickParam();
  // The one place the cards are cleared. Moving the button by hand clears only the actions,
  // since the cards were dealt all the same.
  const startNewHand = () => {
    setPick(EMPTY_PICK);
    ctrl.fetch(newHand);
  };
  return (
    <>
      <SeatedTable>
        <HandCards
          cards={pickCards(pick)}
          size="panel"
          onRemove={(i) => setPick(withoutCard(pick, i))}
        />
      </SeatedTable>
      <Button variant="soft" onPress={startNewHand} style={styles.newHand}>
        New hand
      </Button>
      <SectionLabel>Your cards</SectionLabel>
      <RankPad pick={pick} onChange={setPick} />
    </>
  );
}

const styles = StyleSheet.create({
  newHand: { alignSelf: 'center' },
});
