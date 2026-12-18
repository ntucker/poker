import { useRouter } from 'expo-router';

import type { Card } from '../../hands/cards';
import { CardsAsk } from '../../table/ui/CardsAsk';
import type { TableView } from '../../table/ui/tableParams';
import type { TableState } from '../../table/ui/useTable';
import { Note } from '../../ui/Note';
import { YesNoQuestion } from '../../ui/YesNoQuestion';
import { riverState } from '../river';
import { BetAnswerPanel } from './BetAnswerPanel';
import { useShowdown } from './useShowdown';
import { NO_ADVICE_WORDS } from './wording';

export interface RiverBetProps extends TableState {
  readonly view: TableView;
  readonly onCards: (hole: readonly Card[], board: readonly Card[]) => void;
}

/**
 * Facing a bet on a river reached from the street row, where nothing after the flop was entered:
 * the cards still missing, whether only the two of them are left, the pot, and whether to call.
 */
export function RiverBet({ table, ready, view, onCards }: RiverBetProps) {
  const router = useRouter();
  const showdown = useShowdown(view.hole, view.board);
  // A stand-in table has no walk or habits to read: the answer waits for the saved one.
  const state = ready ? riverState(view.turn, showdown, table) : undefined;
  return (
    <>
      <CardsAsk {...view} onCards={onCards} />
      {/* The answer covers a bet from the one other player still in. */}
      {showdown && state && state.twoLeft !== 'known' && (
        <YesNoQuestion
          question="Only you two left?"
          yes="Just us"
          no="More players"
          value={state.twoLeft === 'unasked' ? undefined : state.twoLeft}
          onChange={(twoLeft) => router.setParams({ twoLeft })}
        />
      )}
      {showdown && state?.twoLeft === 'no' && <Note>{NO_ADVICE_WORDS.morePlayers}</Note>}
      {state?.answer && <BetAnswerPanel answer={state.answer} bettor={state.bettor} />}
    </>
  );
}
