import { useController } from '@data-client/react';
import { Button } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { EMPTY_PICK, pickCards, pickedHand, withoutCard } from '../../hands/pick';
import { HandCards } from '../../hands/ui/HandCards';
import { HandPicker } from '../../hands/ui/HandPicker';
import { usePickParam } from '../../hands/ui/usePickParam';
import { useSearchParam } from '../../navigation/useSearchParam';
import { clearedParams, PARAMS_AFTER_WALK, preflopAnswer } from '../../preflop/answer';
import { canTap, chosenTap, type OneTap, type PageParams } from '../../preflop/tap';
import { SeatWalk } from '../../preflop/ui/SeatWalk';
import { SituationButtons } from '../../preflop/ui/SituationButtons';
import { preflopWording } from '../../preflop/ui/wording';
import { WhichSeat } from '../../preflop/ui/WhichSeat';
import {
  foldRest,
  newHand,
  recordAction,
  setTraits,
  undoAction,
} from '../../resources/TableSession';
import { SeatedTable } from '../../table/ui/SeatedTable';
import { useTable } from '../../table/ui/useTable';
import { SectionLabel } from '../../ui/SectionLabel';

/**
 * The hand being played: the table with the dealer button, the player's two cards, what
 * happened before them (one tap, or seat by seat as the hand is played), and what to do.
 */
export default function TableScreen() {
  const ctrl = useController();
  const router = useRouter();
  const { table, ready } = useTable();
  const { hand } = table;
  const [pick, setPick] = usePickParam();
  const params = useTapParams();
  const answer = ready ? preflopAnswer(params, pickedHand(pick), table) : undefined;
  const can = (tap: OneTap) => ready && canTap(tap, table);
  // A new tap or a new hand starts over: the counts, the size and the raiser belong to the last
  // one. The stacks carry over, and so does how the player judges each seat.
  const restartTap = (before?: OneTap) =>
    router.setParams({ ...clearedParams(), before, stack: params.stack });
  // A seat entered or taken back replaces the tap, once the session has saved it.
  const changeWalk = async (change: Promise<unknown>) => {
    await change;
    router.setParams(PARAMS_AFTER_WALK);
  };
  // The one place the cards are cleared, once the button has moved on. Moving the button by
  // hand clears only the actions, since the cards were dealt all the same.
  const startNewHand = async () => {
    await ctrl.fetch(newHand);
    setPick(EMPTY_PICK);
    restartTap();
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
      <SectionLabel>What happened before you?</SectionLabel>
      {hand.stages.preflop.length === 0 && (
        <SituationButtons
          value={ready ? chosenTap(params, table) : undefined}
          onChange={restartTap}
          can={can}
        />
      )}
      <SeatWalk
        table={table}
        disabled={!ready}
        onMove={(move) => changeWalk(ctrl.fetch(recordAction, move))}
        onRestFold={() => changeWalk(ctrl.fetch(foldRest))}
        onUndo={() => changeWalk(ctrl.fetch(undoAction))}
      />
      {answer && (
        <AnswerPanel
          decision={answer.decision}
          wording={preflopWording(answer.input)}
          onFlip={(next) => {
            const { params: flipped, traits } = answer.saveFor(next);
            if (traits) ctrl.fetch(setTraits, traits);
            router.setParams(flipped);
          }}
          canFlip={answer.canFlip}
        >
          {answer.whichSeat && (
            <WhichSeat
              {...answer.whichSeat}
              onChange={(raiser) => router.setParams({ raiser: String(raiser) })}
            />
          )}
        </AnswerPanel>
      )}
      <SectionLabel>Your cards</SectionLabel>
      <HandPicker pick={pick} onChange={setPick} />
    </>
  );
}

/** The one-tap params, once they may be read. */
function useTapParams(): PageParams {
  return {
    before: useSearchParam('before'),
    callers: useSearchParam('callers'),
    size: useSearchParam('size'),
    stack: useSearchParam('stack'),
    raiser: useSearchParam('raiser'),
  };
}

const styles = StyleSheet.create({
  newHand: { alignSelf: 'center' },
});
