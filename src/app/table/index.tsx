import { useController } from '@data-client/react';
import { Button } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import type { FactorResult } from '../../decision/decision';
import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { EMPTY_PICK, pickCards, pickedHand, withoutCard } from '../../hands/pick';
import { HandCards } from '../../hands/ui/HandCards';
import { HandPicker } from '../../hands/ui/HandPicker';
import { usePickParam } from '../../hands/ui/usePickParam';
import { useSearchParam } from '../../navigation/useSearchParam';
import { decidePreflop, type PreflopFactorId, type PreflopInput } from '../../preflop/decide';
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
import { SectionLabel } from '../../ui/SectionLabel';

/** A tap sets any factor but the seats behind, which come from the table. */
const settable = (result: FactorResult<PreflopInput, unknown>) =>
  (result.factor.id as PreflopFactorId) !== 'behind';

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
  // A new tap or a new hand starts over: the counts, the size and the raiser's habit belong to
  // the last one. The stacks carry over.
  const restartTap = (before?: OneTap) =>
    router.setParams({ ...clearedTap(), before, stack: params.stack });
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
      {input && (
        <AnswerPanel
          decision={decidePreflop(input)}
          wording={preflopWording(input)}
          onFlip={(next) => router.setParams(tapParams(next))}
          canFlip={settable}
        />
      )}
      <SectionLabel>What happened before you?</SectionLabel>
      <SituationButtons
        value={ready ? chosenTap(params, table) : undefined}
        onChange={restartTap}
        can={can}
      />
      <SectionLabel>Your cards</SectionLabel>
      <HandPicker pick={pick} onChange={setPick} />
    </>
  );
}

/** The one-tap params, once they may be read. */
function useTapParams(): { readonly [K in keyof Required<TapParams>]: string | undefined } {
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
