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
import { canSetFactor, decidePreflop, type PreflopInput } from '../../preflop/decide';
import { canSetInWalk, walkInput } from '../../preflop/input';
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
  const { table, hand, ready } = tableState;
  const [pick, setPick] = usePickParam();
  const params = useTapParams();
  const cards = pickedHand(pick);
  // The one tap is the shortcut before any seat is entered; once the walk starts, it answers.
  const walking = hand.stages.preflop.length > 0;
  const tapped = ready && !walking ? tapInput(params, cards, table) : undefined;
  const input = tapped ?? (ready ? walkInput(cards, table, hand, params) : undefined);
  const can = (tap: OneTap) => ready && canTap(tap, table);
  // A new tap or a new hand starts over: the counts, the size and the raiser's habit belong to
  // the last one. The stacks carry over.
  const restartTap = (before?: OneTap) =>
    router.setParams({ ...clearedTap(), before, stack: params.stack });
  // A seat entered replaces the tap. The raiser's habit stays until the raiser changes.
  const walk = async (change: Promise<unknown>, raiserChanges: boolean) => {
    router.setParams({
      ...clearedTap(),
      stack: params.stack,
      raises: raiserChanges ? undefined : params.raises,
    });
    await change;
  };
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
        hand={hand}
        disabled={!ready}
        onMove={(move: Move) => walk(ctrl.fetch(recordAction, move), move.kind === 'raise')}
        onRestFold={() => walk(ctrl.fetch(foldRest), false)}
        onUndo={() => walk(ctrl.fetch(undoAction), lastWasRaise)}
      />
      {input && <Answer input={input} walked={!tapped} />}
      <SectionLabel>Your cards</SectionLabel>
      <HandPicker pick={pick} onChange={setPick} />
    </>
  );
}

/** The answer; a tap on a line sets what the one tap or the walk left open. */
function Answer({ input, walked }: { input: PreflopInput; walked: boolean }) {
  const router = useRouter();
  return (
    <AnswerPanel
      decision={decidePreflop(input)}
      wording={preflopWording(input)}
      onFlip={(next) =>
        router.setParams(walked ? { stack: next.stack, raises: next.raises } : tapParams(next))
      }
      canFlip={walked ? canSetInWalk : canSetFactor}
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
