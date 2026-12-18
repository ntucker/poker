import { useController } from '@data-client/react';
import { Text } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { dealOf } from '../../hands/exactCards';
import { DealPicker, useDealParams } from '../../hands/ui/DealPicker';
import { useSearchParam } from '../../navigation/useSearchParam';
import { PotSlider } from '../../price/ui/PotSlider';
import { setTraits } from '../../resources/TableSession';
import type { TableState } from '../../table/ui/useTable';
import { WhichSeat } from '../../table/ui/WhichSeat';
import { useBrand } from '../../theme/useBrand';
import { Note } from '../../ui/Note';
import { Segmented } from '../../ui/Segmented';
import { showdownOf } from '../range';
import { RIVER_BOARD, riverState, type BetAnswer } from '../river';
import { facingBetWording, neededWords } from './wording';

/**
 * Facing a bet on the last card: the player's cards and the board, whether only the two of them
 * are left, the pot, and whether to call.
 */
export function RiverBet({ table, ready }: TableState) {
  const router = useRouter();
  const cards = useDealParams();
  const deal = dealOf(cards.hole, cards.board, [RIVER_BOARD]);
  // Scored apart from the rest, so the React Compiler keeps it while only the cards stay the
  // same: a change to the pot or the seats doesn't score the deal again.
  const showdown = deal && showdownOf(deal);
  const params = {
    twoLeft: useSearchParam('twoLeft'),
    bettor: useSearchParam('bettor'),
    pot: useSearchParam('pot'),
  };
  // A stand-in table has no walk or habits to read: the answer waits for the saved one.
  const state = ready ? riverState(params, showdown, table) : undefined;
  return (
    <>
      <DealPicker {...cards} boardCards={RIVER_BOARD} />
      {deal && state && state.twoLeft !== 'known' && (
        <TwoLeftQuestion
          value={state.twoLeft === 'unasked' ? undefined : state.twoLeft}
          onChange={(twoLeft) => router.setParams({ twoLeft })}
        />
      )}
      {deal && state?.twoLeft === 'no' && (
        <Note>No answer with more players in: it covers a bet when only you two are left.</Note>
      )}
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
function BetAnswerPanel({ answer, bettor }: { answer: BetAnswer; bettor: number | undefined }) {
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
