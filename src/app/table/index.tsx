import { useController } from '@data-client/react';
import { Button } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { EMPTY_PICK, pickCards, pickedHand, withoutCard, type Pick } from '../../hands/pick';
import { HandCards } from '../../hands/ui/HandCards';
import { HandPicker } from '../../hands/ui/HandPicker';
import { usePickParam } from '../../hands/ui/usePickParam';
import { useSearchParam } from '../../navigation/useSearchParam';
import { clearedParams, PARAMS_AFTER_WALK, preflopAnswer } from '../../preflop/answer';
import { canTap, chosenTap, type OneTap, type PageParams } from '../../preflop/tap';
import { SeatWalk } from '../../preflop/ui/SeatWalk';
import { SituationButtons } from '../../preflop/ui/SituationButtons';
import { preflopWording } from '../../preflop/ui/wording';
import { WhichSeat } from '../../table/ui/WhichSeat';
import {
  foldRest,
  newHand,
  movedOn,
  recordAction,
  setTraits,
  stampOf,
  undoAction,
  type HandStamp,
} from '../../resources/TableSession';
import { RIVER_PARAMS } from '../../postflop/river';
import { RiverBet } from '../../postflop/ui/RiverBet';
import { SeatedTable } from '../../table/ui/SeatedTable';
import { useTable, type TableState } from '../../table/ui/useTable';
import { Segmented } from '../../ui/Segmented';
import { SectionLabel } from '../../ui/SectionLabel';

/** The two points of a hand the table answers: before the flop, and facing a bet on the river. */
type Street = 'preflop' | 'river';
const STREETS = [
  { value: 'preflop', label: 'Before the flop' },
  { value: 'river', label: 'River bet' },
] as const;

/** Every river param, cleared. */
const NO_RIVER = Object.fromEntries(RIVER_PARAMS.map((name) => [name, undefined]));

/**
 * The hand being played: the table with the dealer button, and what to do before the flop or
 * facing a bet on the river.
 */
export default function TableScreen() {
  const ctrl = useController();
  const router = useRouter();
  const tableState = useTable();
  const { ready } = tableState;
  const street: Street = useSearchParam('street') === 'river' ? 'river' : 'preflop';
  const [pick, setPick] = usePickParam();
  const stack = useSearchParam('stack');
  // The one place the cards are cleared, once the button has moved on. Moving the button by
  // hand clears only the actions, since the cards were dealt all the same. The next hand starts
  // before the flop; the stacks carry over, and so does how the player judges each seat.
  const startNewHand = async () => {
    const at = stampOf(tableState.table);
    if (!movedOn(await ctrl.fetch(newHand, { at }), at)) return; // a stale tap, refused
    setPick(EMPTY_PICK);
    router.setParams({ ...clearedParams(), ...NO_RIVER, street: undefined, stack });
  };
  return (
    <>
      <SeatedTable {...tableState}>
        {street === 'preflop' && (
          <HandCards
            cards={pickCards(pick)}
            size="panel"
            onRemove={(i) => setPick(withoutCard(pick, i))}
          />
        )}
      </SeatedTable>
      <Button variant="soft" disabled={!ready} onPress={startNewHand} style={styles.newHand}>
        New hand
      </Button>
      <Segmented
        role="tab"
        label="Where the hand is"
        value={street}
        onChange={(next) => router.setParams({ street: next === 'river' ? next : undefined })}
        segments={STREETS}
      />
      {street === 'river' ? (
        <RiverBet {...tableState} />
      ) : (
        <BeforeTheFlop {...tableState} pick={pick} setPick={setPick} />
      )}
    </>
  );
}

/**
 * Before the flop: what happened before the player (one tap, or seat by seat as the hand is
 * played), their two cards, and what to do.
 */
function BeforeTheFlop({
  table,
  ready,
  pick,
  setPick,
}: TableState & { pick: Pick; setPick: (next: Pick) => void }) {
  const ctrl = useController();
  const router = useRouter();
  const { hand } = table;
  const params = useTapParams();
  const answer = ready ? preflopAnswer(params, pickedHand(pick), table) : undefined;
  const can = (tap: OneTap) => ready && canTap(tap, table);
  // A new tap starts over: the counts, the size and the raiser belong to the last one. The stacks
  // carry over, and so does how the player judges each seat.
  const restartTap = (before?: OneTap) =>
    router.setParams({ ...clearedParams(), before, stack: params.stack });
  // A seat entered or taken back replaces the tap, once the session has saved it; a stale tap the
  // session refused changes nothing.
  const changeWalk = async (change: Promise<HandStamp>, at: HandStamp) => {
    if (movedOn(await change, at)) router.setParams(PARAMS_AFTER_WALK);
  };
  return (
    <>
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
        onMove={(move) => {
          const at = stampOf(table);
          changeWalk(ctrl.fetch(recordAction, { move, at }), at);
        }}
        onRestFold={() => {
          const at = stampOf(table);
          changeWalk(ctrl.fetch(foldRest, { at }), at);
        }}
        onUndo={() => {
          const at = stampOf(table);
          changeWalk(ctrl.fetch(undoAction, { at }), at);
        }}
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
              question="Which seat raised?"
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
