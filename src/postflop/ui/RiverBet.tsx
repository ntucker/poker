import { useController } from '@data-client/react';
import { Text } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { DealPicker, useDealParams } from '../../hands/ui/DealPicker';
import { BLUFFS_BIG, type JudgedTable } from '../../opponents/traits';
import { potSteps } from '../../outs/price';
import { PotSlider } from '../../outs/ui/PotSlider';
import { setTraits } from '../../resources/TableSession';
import type { PlayedTable } from '../../table/hand';
import { WhichSeat } from '../../table/ui/WhichSeat';
import { useSearchParam } from '../../navigation/useSearchParam';
import { useBrand } from '../../theme/useBrand';
import { Note } from '../../ui/Note';
import { Segmented } from '../../ui/Segmented';
import { decideFacingBet, neededAgainst, type FacingBetInput } from '../decide';
import { riverState, type RiverState } from '../river';
import { facingBetWording, neededWords } from './wording';

export interface RiverBetProps {
  readonly table: PlayedTable & JudgedTable;
}

/**
 * Facing a bet on the last card: the player's cards and the board, whether only the two of them
 * are left, the pot, and whether to call.
 */
export function RiverBet({ table }: RiverBetProps) {
  const router = useRouter();
  const cards = useDealParams();
  const state = riverState(
    {
      hole: useSearchParam('hole'),
      board: useSearchParam('board'),
      twoLeft: useSearchParam('twoLeft'),
      bettor: useSearchParam('bettor'),
      pot: useSearchParam('pot'),
    },
    table,
  );
  return (
    <>
      <DealPicker {...cards} boardCards={5} />
      {state.dealt && state.twoLeft !== 'known' && (
        <TwoLeftQuestion
          value={state.twoLeft}
          onChange={(twoLeft) => router.setParams({ twoLeft })}
        />
      )}
      {state.dealt && state.twoLeft === 'no' && (
        <Note>This answer covers a bet from the one other player still in.</Note>
      )}
      {state.input && <BetAnswer state={state} input={state.input} />}
    </>
  );
}

/** "Only you two left?": the answer covers a bet from the one other player still in. */
function TwoLeftQuestion({
  value,
  onChange,
}: {
  value: RiverState['twoLeft'];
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
        value={value === 'yes' || value === 'no' ? value : undefined}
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
function BetAnswer({ state, input }: { state: RiverState; input: FacingBetInput }) {
  const ctrl = useController();
  const router = useRouter();
  const level = input.bluffsBig ?? BLUFFS_BIG.fallback;
  const needed = neededAgainst(input.showdown, level);
  const finite = Number.isFinite(needed) ? needed : undefined;
  const steps = potSteps(Math.max(finite ?? 0, input.multiple ?? 0));
  const { bettor } = state;
  const decision = decideFacingBet(input, steps);
  const habitFlips = decision.factors.some(
    (result) => result.factor.id === BLUFFS_BIG.id && result.flips.length > 0,
  );
  return (
    <>
      <PotSlider multiple={input.multiple} steps={steps} needed={finite} />
      {input.multiple === undefined ? (
        <Note>{neededWords(needed)}</Note>
      ) : (
        <AnswerPanel
          decision={decision}
          wording={facingBetWording(bettor)}
          onFlip={(next) => {
            if (next.multiple !== input.multiple) {
              router.setParams({ pot: String(next.multiple) });
            } else if (bettor !== undefined) {
              ctrl.fetch(setTraits, { seat: bettor, traits: { bluffsBig: next.bluffsBig } });
            }
          }}
          // The bettor's habit is saved on their seat, so it waits for the seat.
          canFlip={(result) => result.factor.id !== BLUFFS_BIG.id || bettor !== undefined}
        >
          {/* Asked only while the bettor's habit flips the answer and the walk leaves a choice. */}
          {habitFlips && state.others.length > 1 && (
            <WhichSeat
              question="Which seat bet?"
              seats={state.others}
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
