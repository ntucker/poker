import { useController } from '@data-client/react';
import { Text } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import type { Card } from '../../hands/cards';
import { dealOf } from '../../hands/exactCards';
import { PotSlider } from '../../outs/ui/PotSlider';
import { setTraits } from '../../resources/TableSession';
import { CardsAsk } from '../../table/ui/CardsAsk';
import type { TableView } from '../../table/ui/tableParams';
import type { TableState } from '../../table/ui/useTable';
import { WhichSeat } from '../../table/ui/WhichSeat';
import { useBrand } from '../../theme/useBrand';
import { Note } from '../../ui/Note';
import { Segmented } from '../../ui/Segmented';
import { showdownOf } from '../range';
import { RIVER_BOARD, riverState, type BetAnswer } from '../river';
import { facingBetWording, NO_ADVICE_WORDS, neededWords } from './wording';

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
  const deal = dealOf(view.hole, view.board, [RIVER_BOARD]);
  // Scored apart from the rest, so the React Compiler keeps it while only the cards stay the
  // same: a change to the pot or the seats doesn't score the deal again.
  const showdown = deal && showdownOf(deal);
  // A stand-in table has no walk or habits to read: the answer waits for the saved one.
  const state = ready ? riverState(view.turn, showdown, table) : undefined;
  return (
    <>
      <CardsAsk {...view} boardLength={RIVER_BOARD} onCards={onCards} />
      {deal && state && state.twoLeft !== 'known' && (
        <TwoLeftQuestion
          value={state.twoLeft === 'unasked' ? undefined : state.twoLeft}
          onChange={(twoLeft) => router.setParams({ twoLeft })}
        />
      )}
      {deal && state?.twoLeft === 'no' && <Note>{NO_ADVICE_WORDS.morePlayers}</Note>}
      {state?.answer && <BetAnswerPanel answer={state.answer} bettor={state.bettor} />}
    </>
  );
}

/** "Only you two left?": the answer covers a bet from the one other player still in. */
function TwoLeftQuestion({
  value,
  onChange,
}: {
  value: 'yes' | 'no' | undefined;
  onChange: (value: 'yes' | 'no') => void;
}) {
  const brand = useBrand();
  return (
    <View style={styles.question}>
      <Text role="body" style={[styles.ask, { color: brand('text') }]}>
        Only you two left?
      </Text>
      <Segmented
        label="Only you two left?"
        value={value}
        onChange={onChange}
        segments={[
          { value: 'yes', label: 'Just us' },
          { value: 'no', label: 'More players' },
        ]}
      />
    </View>
  );
}

/** The pot on a slider, then the answer: what pot calls until it is set, the action once it is. */
export function BetAnswerPanel({
  answer,
  bettor,
}: {
  answer: BetAnswer;
  bettor: number | undefined;
}) {
  const ctrl = useController();
  const router = useRouter();
  const { input, decision, steps, needed, whichSeat } = answer;
  return (
    <>
      <PotSlider multiple={input.multiple} steps={steps} needed={needed} />
      {input.multiple === undefined ? (
        <Note>{neededWords(needed ?? Infinity)}</Note>
      ) : (
        <AnswerPanel
          decision={decision}
          wording={facingBetWording(bettor)}
          onFlip={(next) => {
            const save = answer.saveFor(next);
            if ('traits' in save) ctrl.fetch(setTraits, save.traits);
            else router.setParams(save);
          }}
          canFlip={answer.canFlip}
        >
          {whichSeat && (
            <WhichSeat
              question="Which seat bet?"
              seats={whichSeat}
              chosen={bettor}
              onChange={(seat) => router.setParams({ bettor: String(seat) })}
            />
          )}
        </AnswerPanel>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  question: { gap: 6 },
  ask: { fontWeight: '600' },
});
