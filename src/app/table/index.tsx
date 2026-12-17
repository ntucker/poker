import { useController } from '@data-client/react';
import { Button } from '@reactive/silk-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { EMPTY_PICK, pickCards, pickedHand, withoutCard } from '../../hands/pick';
import { HandCards } from '../../hands/ui/HandCards';
import { HandPicker } from '../../hands/ui/HandPicker';
import { usePickParam } from '../../hands/ui/usePickParam';
import { decidePreflop, type PreflopInput } from '../../preflop/decide';
import {
  canTap,
  chosenTap,
  TAP_PARAMS,
  tapInput,
  tapParams,
  type OneTap,
  type TapParams,
} from '../../preflop/tap';
import { SituationButtons } from '../../preflop/ui/SituationButtons';
import { preflopWording } from '../../preflop/ui/wording';
import { newHand } from '../../resources/TableSession';
import { SeatedTable } from '../../table/ui/SeatedTable';
import { useTable } from '../../table/ui/useTable';
import { useHydrated } from '../../theme/useHydrated';
import { SectionLabel } from '../../ui/SectionLabel';

/** Seats behind come from the table, so their lines can't be tapped. */
const FROM_THE_TABLE = ['behind'];

/**
 * The hand being played: the table with the dealer button, the player's two cards, what
 * happened before them in one tap, and what to do.
 */
export default function TableScreen() {
  const ctrl = useController();
  const router = useRouter();
  const { table, ready } = useTable();
  const [pick, setPick] = usePickParam();
  const params = useTapParams();
  const input = ready ? tapInput(params, pickedHand(pick), table) : undefined;
  const can = (tap: OneTap) => ready && canTap(tap, table);
  // A new tap starts over: the counts and sizes set for the last one don't carry over.
  const setTap = (tap: OneTap) =>
    router.setParams({ ...clearedTap(), before: tap, stack: params.stack });
  // The one place the cards are cleared, once the button has moved on. Moving the button by
  // hand clears only the actions, since the cards were dealt all the same. The stacks carry
  // over to the next hand.
  const startNewHand = async () => {
    await ctrl.fetch(newHand);
    setPick(EMPTY_PICK);
    router.setParams({ ...clearedTap(), stack: params.stack });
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
      {input && <PreflopAnswer input={input} onSet={(next) => router.setParams(tapParams(next))} />}
      <SectionLabel>What happened before you?</SectionLabel>
      <SituationButtons
        value={ready ? chosenTap(params, table) : undefined}
        onChange={setTap}
        can={can}
      />
      <SectionLabel>Your cards</SectionLabel>
      <HandPicker pick={pick} onChange={setPick} />
    </>
  );
}

function PreflopAnswer({
  input,
  onSet,
}: {
  input: PreflopInput;
  onSet: (input: PreflopInput) => void;
}) {
  return (
    <AnswerPanel
      decision={decidePreflop(input)}
      wording={preflopWording(input)}
      onFlip={onSet}
      fixed={FROM_THE_TABLE}
    />
  );
}

/** The one-tap params, once they may be read. */
function useTapParams(): TapParams {
  const hydrated = useHydrated();
  const params = useLocalSearchParams<Record<keyof TapParams, string | undefined>>();
  return hydrated ? params : {};
}

function clearedTap() {
  return Object.fromEntries(TAP_PARAMS.map((name) => [name, undefined]));
}

const styles = StyleSheet.create({
  newHand: { alignSelf: 'center' },
});
