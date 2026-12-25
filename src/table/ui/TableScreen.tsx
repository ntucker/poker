import { useController } from '@data-client/react';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import type { Card } from '../../hands/cards';
import { formatCards } from '../../hands/exactCards';
import { formatPick, pickedHand, type Pick } from '../../hands/pick';
import { BoardCards } from '../../hands/ui/BoardCards';
import { HandCards } from '../../hands/ui/HandCards';
import { HandPicker } from '../../hands/ui/HandPicker';
import { useSearchParam } from '../../navigation/useSearchParam';
import { RiverBet } from '../../postflop/ui/RiverBet';
import { rowDrawBet } from '../../postflop/spot';
import { DrawBetAnswer } from '../../postflop/ui/DrawBetAnswer';
import { WalkedTurn } from '../../postflop/ui/WalkedTurn';
import { clearedParams, preflopAnswer } from '../../preflop/answer';
import { canTap, chosenTap, type OneTap, type PageParams } from '../../preflop/tap';
import { SituationButtons } from '../../preflop/ui/SituationButtons';
import { preflopWording } from '../../preflop/ui/wording';
import {
  foldRest,
  newHand,
  recordAction,
  setTraits,
  stampOf,
  undoAction,
} from '../../resources/TableSession';
import { BOARD_LENGTH, isWalked, type Move } from '../hand';
import { SeatedTable } from './SeatedTable';
import { NewHandButton, SeatWalk } from './SeatWalk';
import { StreetRow } from './StreetRow';
import {
  NO_TURN,
  paramsToFix,
  TABLE_PARAMS,
  tableView,
  withoutHandCard,
  type TableParams,
} from './tableParams';
import { useTable, type TableState } from './useTable';
import { WhichSeat } from './WhichSeat';
import { useHydrated } from '../../theme/useHydrated';
import { SectionLabel } from '../../ui/SectionLabel';

/**
 * The hand being played: the table with the dealer button, the street it is on, the seats as
 * they act street by street, and what to do on the player's turn.
 */
export function TableScreen() {
  const ctrl = useController();
  const router = useRouter();
  // The fix below runs on the first render after a link pushes this page, while the router's
  // setParams still reaches the page underneath, so it writes through this page's own route. Taps
  // come later, once this page shows, so they use the router.
  const navigation = useNavigation<{ setParams(params: TableParams): void }>();
  const tableState = useTable();
  const { table, ready } = tableState;
  const hydrated = useHydrated();
  const params = useTableParams(hydrated);
  const view = tableView(params, table, ready);
  // The one place params are dropped as the hand moves on (an act, undo, Rest, New hand, a moved
  // button): what no longer belongs to the saved hand goes from the page too.
  const fix = ready && hydrated ? paramsToFix(params, table) : undefined;
  useEffect(() => {
    if (fix) navigation.setParams(fix);
  });
  // The hand and street where the player tapped a card, theirs or an empty board slot, before a
  // turn needed the cards: the picker shows until the street or the hand changes.
  const askKey = `${table.handId}.${view.street}`;
  const [askingOn, setAskingOn] = useState<string>();
  const asking = askingOn === askKey;
  const setPick = (next: Pick) =>
    router.setParams({ hand: formatPick(next) || undefined, hole: undefined });
  // From the first exact card on, the exact cards are the one source of the player's cards.
  const setCards = (hole: readonly Card[], board: readonly Card[]) =>
    router.setParams({
      hole: formatCards(hole) || undefined,
      board: formatCards(board) || undefined,
      ...(hole.length > 0 && { hand: undefined }),
    });
  // What a card tap changes depends on the street, which the saved walk sets, so the taps wait for
  // it, as seat taps do. A tap on the player's card asks for the card given back; the picker is
  // drawn only after the flop.
  const cardTaps = ready
    ? {
        hand: (i: number) => {
          setPick(withoutHandCard(view, i));
          setAskingOn(askKey);
        },
        board: (i: number) =>
          setCards(
            view.hole,
            view.board.filter((_, at) => at !== i),
          ),
        empty: () => setAskingOn(askKey),
      }
    : undefined;
  // Each change to the hand moves its stamp on, and the params it ends are dropped above.
  const walk = {
    table,
    disabled: !ready,
    onMove: (move: Move) => ctrl.fetch(recordAction, { move, at: stampOf(table) }),
    onRestFold: () => ctrl.fetch(foldRest, { at: stampOf(table) }),
    onUndo: () => ctrl.fetch(undoAction, { at: stampOf(table) }),
    onNewHand: () => ctrl.fetch(newHand, { at: stampOf(table) }),
  };
  const afterFlop = view.street !== 'preflop';
  return (
    <>
      <SeatedTable {...tableState}>
        <View style={[styles.felt, afterFlop && styles.feltWithBoard]}>
          {afterFlop && (
            <BoardCards
              size="list"
              cards={Array.from({ length: BOARD_LENGTH[view.street] }, (_, i) => view.board[i])}
              onRemove={cardTaps?.board}
              onEmpty={cardTaps?.empty}
            />
          )}
          <HandCards
            cards={view.cards}
            // Beside the board the cards shrink to its size, so the column clears the top seats.
            size={afterFlop ? 'inline' : 'panel'}
            onRemove={cardTaps?.hand}
          />
        </View>
      </SeatedTable>
      <StreetRow
        street={view.street}
        walked={view.walked}
        // Another street is another turn: what was said about this one goes.
        onChange={(street) => {
          if (street === view.street) return;
          router.setParams({ ...NO_TURN, street: street === 'preflop' ? undefined : street });
        }}
      />
      {!afterFlop ? (
        <BeforeTheFlop {...tableState} pick={view.pick} setPick={setPick}>
          <SeatWalk {...walk} />
        </BeforeTheFlop>
      ) : view.walked ? (
        <>
          <SeatWalk {...walk} />
          {ready && <WalkedTurn table={table} view={view} asking={asking} onCards={setCards} />}
        </>
      ) : (
        <>
          {view.street === 'river' ? (
            <RiverBet {...tableState} view={view} onCards={setCards} />
          ) : (
            <DrawBetAnswer bet={rowDrawBet(view.street)} view={view} onCards={setCards} />
          )}
          {/* With no walk on screen, New hand is still one tap away. */}
          <NewHandButton disabled={walk.disabled} onPress={walk.onNewHand} style={styles.newHand} />
        </>
      )}
    </>
  );
}

/**
 * Before the flop: what happened before the player (one tap, or seat by seat as the hand is
 * played, the walk given as `children`), their two cards, and what to do.
 */
function BeforeTheFlop({
  table,
  ready,
  pick,
  setPick,
  children,
}: TableState & { pick: Pick; setPick: (next: Pick) => void; children: ReactNode }) {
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
  return (
    <>
      <SectionLabel>What happened before you?</SectionLabel>
      {!isWalked(hand) && (
        <SituationButtons
          value={ready ? chosenTap(params, table) : undefined}
          onChange={restartTap}
          can={can}
        />
      )}
      {children}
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

/** The table's own params, once they may be read: none on the pre-rendered first render. */
function useTableParams(hydrated: boolean): TableParams {
  const all = useLocalSearchParams<Record<string, string | undefined>>();
  return hydrated ? Object.fromEntries(TABLE_PARAMS.map((name) => [name, all[name]])) : {};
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
  // Lifted clear of the dealer button in front of the player's seat.
  felt: { alignItems: 'center', gap: 4, marginBottom: 24 },
  // The smaller column needs less lift to clear the dealer button.
  feltWithBoard: { marginBottom: 12 },
  newHand: { alignSelf: 'flex-start' },
});
