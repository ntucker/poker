import { Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { dealOf, type Deal } from '../../hands/exactCards';
import { BoardCards } from '../../hands/ui/BoardCards';
import { DealPicker, useDealParams } from '../../hands/ui/DealPicker';
import { useSearchParam } from '../../navigation/useSearchParam';
import { outsCount, outsOf, winningSteps, type OutGroup } from '../../outs/count';
import { decideDraw } from '../../outs/decide';
import { unseenWith } from '../../outs/draws';
import { multipleNeededOn, potOf, potSteps } from '../../price/price';
import { CATEGORY_NAME, groupsWords, handWording } from '../../outs/ui/handWording';
import { PotSlider } from '../../price/ui/PotSlider';
import { multipleText } from '../../price/ui/words';
import { useBrand } from '../../theme/useBrand';
import { Felt } from '../../ui/Felt';
import { Note } from '../../ui/Note';

/** The flop or the turn: the street's next card is the one priced. */
const TURN = 4;
const BOARD_LENGTHS = [3, TURN];

/** My hand: pick the cards, enter the price, and see the outs and whether to call. */
export default function MyHand() {
  const cards = useDealParams();
  const deal = dealOf(cards.hole, cards.board, BOARD_LENGTHS);
  return (
    <>
      <DealPicker {...cards} boardCards={TURN} />
      {deal && <DealAnswer deal={deal} />}
    </>
  );
}

/** A made hand, no outs, or the outs and the price that calls them. */
function DealAnswer({ deal }: { deal: Deal }) {
  const outs = outsOf(deal);
  if (outs.kind === 'made') {
    return <Note>You have {CATEGORY_NAME[outs.category]}.</Note>;
  }
  if (outs.groups.length === 0) {
    return <Note>No outs under this estimate.</Note>;
  }
  return (
    <>
      <OutsFound groups={outs.groups} />
      <Price groups={outs.groups} unseen={unseenWith(deal.board.length)} />
    </>
  );
}

/** How many outs, what each makes, and the cards themselves. */
function OutsFound({ groups }: { groups: readonly OutGroup[] }) {
  const brand = useBrand();
  return (
    <Felt>
      <View style={styles.count}>
        <Text style={[styles.outs, { color: brand('text') }]}>{outsCount(groups)} outs</Text>
        <Text role="bodySm" style={[styles.groups, { color: brand('textSecondary') }]}>
          {groupsWords(groups)}
        </Text>
      </View>
      {groups.map((group) => (
        <BoardCards key={group.category} size="list" cards={group.cards} />
      ))}
    </Felt>
  );
}

/** The price as the pot in calls, set on a slider, and the answer once it is set. */
function Price({ groups, unseen }: { groups: readonly OutGroup[]; unseen: number }) {
  const brand = useBrand();
  const multiple = potOf(useSearchParam('pot'));
  const outs = outsCount(groups);
  const needed = multipleNeededOn(outs, unseen);
  const steps = potSteps(Math.max(needed, multiple ?? 0));
  // The first price the slider offers that calls.
  const callsFrom = steps.find((step) => step >= needed)!;
  return (
    <>
      <PotSlider multiple={multiple} steps={steps} needed={needed} />
      {multiple === undefined ? (
        <Note>
          Call when the pot is {multipleText(callsFrom)}× your call or more, if these cards win.
        </Note>
      ) : (
        <AnswerPanel
          decision={decideDraw({
            outs,
            unseen,
            multiple,
            potSteps: steps,
            winningSteps: winningSteps(groups),
          })}
          wording={handWording(groups)}
        >
          {/* With more than one group, the row for how many outs win states it. */}
          {groups.length === 1 && (
            <Text role="bodySm" style={{ color: brand('textSecondary') }}>
              If these cards win.
            </Text>
          )}
        </AnswerPanel>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  count: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  outs: { fontSize: 28, fontWeight: '800' },
  groups: { flexShrink: 1 },
});
