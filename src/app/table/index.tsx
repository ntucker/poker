import { useController } from '@data-client/react';
import { Button } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AnswerPanel, type AnswerPanelProps } from '../../decision/ui/AnswerPanel';
import { EMPTY_PICK, pickCards, pickedHand, withoutCard } from '../../hands/pick';
import { HandCards } from '../../hands/ui/HandCards';
import { HandPicker } from '../../hands/ui/HandPicker';
import { usePickParam } from '../../hands/ui/usePickParam';
import { useSearchParam } from '../../navigation/useSearchParam';
import { canSetFactor, canSetInWalk, decidePreflop, type PreflopInput } from '../../preflop/decide';
import { walkInput } from '../../preflop/input';
import {
  canTap,
  chosenTap,
  TAP_PARAMS,
  tapInput,
  tapParams,
  type OneTap,
  type TapParams,
} from '../../preflop/tap';
import { SeatWalk } from '../../preflop/ui/SeatWalk';
import { SituationButtons } from '../../preflop/ui/SituationButtons';
import { preflopWording } from '../../preflop/ui/wording';
import { foldRest, newHand, recordAction, undoAction } from '../../resources/TableSession';
import type { Move } from '../../table/hand';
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
  const tableState = useTable();
  const { table, ready } = tableState;
  const { hand } = table;
  const [pick, setPick] = usePickParam();
  const params = useTapParams();
  const cards = pickedHand(pick);
  // The one tap is the shortcut before any seat is entered; once the walk starts, it answers.
  const walking = hand.stages.preflop.length > 0;
  const tapped = ready && !walking ? tapInput(params, cards, table) : undefined;
  const walked = ready && !tapped ? walkInput(cards, table, hand, params) : undefined;
  const can = (tap: OneTap) => ready && canTap(tap, table);
  // A new tap or a new hand starts over: the counts, the size and the raiser's habit belong to
  // the last one. The stacks carry over.
  const restartTap = (before?: OneTap) =>
    router.setParams({ ...clearedTap(), before, stack: params.stack });
  // A seat entered replaces the tap. The raiser's habit stays until a raise is entered or
  // taken back, since then it was about another raiser.
  const enterSeats = async (change: Promise<unknown>, raises: 'sameRaiser' | 'raiserChanges') => {
    router.setParams({
      ...clearedTap(),
      stack: params.stack,
      raises: raises === 'sameRaiser' ? params.raises : undefined,
    });
    await change;
  };
  const raiserIf = (raise: boolean) => (raise ? 'raiserChanges' : 'sameRaiser');
  const lastWasRaise = hand.stages.preflop.at(-1)?.kind === 'raise';
  // The one place the cards are cleared, once the button has moved on. Moving the button by
  // hand clears only the actions, since the cards were dealt all the same.
  const startNewHand = async () => {
    await ctrl.fetch(newHand);
    setPick(EMPTY_PICK);
    restartTap();
  };
  return (
    <>
      <SeatedTable {...tableState}>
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
      {!walking && (
        <SituationButtons
          value={ready ? chosenTap(params, table) : undefined}
          onChange={restartTap}
          can={can}
        />
      )}
      <SeatWalk
        table={table}
        disabled={!ready}
        onMove={(move: Move) =>
          enterSeats(ctrl.fetch(recordAction, move), raiserIf(move.kind === 'raise'))
        }
        onRestFold={() => enterSeats(ctrl.fetch(foldRest), 'sameRaiser')}
        onUndo={() => enterSeats(ctrl.fetch(undoAction), raiserIf(lastWasRaise))}
      />
      {tapped && (
        <Answer
          input={tapped}
          onFlip={(next) => router.setParams(tapParams(next))}
          canFlip={canSetFactor}
        />
      )}
      {walked && (
        <Answer
          input={walked}
          onFlip={(next) => router.setParams({ stack: next.stack, raises: next.raises })}
          canFlip={canSetInWalk}
        />
      )}
      <SectionLabel>Your cards</SectionLabel>
      <HandPicker pick={pick} onChange={setPick} />
    </>
  );
}

type AnswerProps = Pick<AnswerPanelProps<PreflopInput>, 'onFlip' | 'canFlip'> & {
  readonly input: PreflopInput;
};

/** The pre-flop answer; a tap on a line sets the input that `canFlip` allows. */
function Answer({ input, onFlip, canFlip }: AnswerProps) {
  return (
    <AnswerPanel
      decision={decidePreflop(input)}
      wording={preflopWording(input)}
      onFlip={onFlip}
      canFlip={canFlip}
    />
  );
}

/** The one-tap params, once they may be read. */
function useTapParams(): Record<keyof TapParams, string | undefined> {
  return {
    before: useSearchParam('before'),
    callers: useSearchParam('callers'),
    size: useSearchParam('size'),
    stack: useSearchParam('stack'),
    raises: useSearchParam('raises'),
  };
}

function clearedTap() {
  return Object.fromEntries(TAP_PARAMS.map((name) => [name, undefined]));
}

const styles = StyleSheet.create({
  newHand: { alignSelf: 'center' },
});
