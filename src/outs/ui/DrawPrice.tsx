import { Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { BoardCards } from '../../hands/ui/BoardCards';
import { potOf, potSteps, settledPot, type PotRange } from '../../price/price';
import { PotSlider } from '../../price/ui/PotSlider';
import { multipleText, potFlipWords } from '../../price/ui/words';
import { useBrand } from '../../theme/useBrand';
import { Felt } from '../../ui/Felt';
import { Note } from '../../ui/Note';
import { outsCount, winningSteps, type OutGroup } from '../count';
import { decideDraw } from '../decide';
import { neededFor, pricedCards, type CardsSeen } from '../draws';
import { conditionWords, groupsWords, handWording, type Conditions } from './handWording';

/** How many outs, what each makes, and the cards themselves. */
export function OutsFound({ groups }: { groups: readonly OutGroup[] }) {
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

export interface DrawPriceProps {
  readonly groups: readonly OutGroup[];
  /** The unseen cards the next card comes from: 47 on the flop, 46 on the turn. */
  readonly unseen: number;
  /** The `pot` param: the pot in calls, once the player sets it. */
  readonly pot: string | undefined;
  /**
   * The pots the bet allows. While the player has set none, the answer prices an end of it where
   * every pot in it gives the same answer; else the pot stays unset.
   */
  readonly pots?: PotRange;
  /**
   * The cards the call sees; the next one when left out. `either` when it may see both: the
   * next card is priced, and a line says so where both would change the answer.
   */
  readonly cards?: CardsSeen | 'either';
  /** What the answer assumes besides "these cards win". */
  readonly conditions?: Omit<Conditions, 'cardsWin'>;
}

/** The price as the pot in calls, set on a slider, and the answer once it is set. */
export function DrawPrice({ groups, unseen, pot, pots, cards, conditions }: DrawPriceProps) {
  const brand = useBrand();
  const outs = outsCount(groups);
  const needed = neededFor(outs, unseen, pricedCards(cards));
  // A call that may see both cards has a second break-even, which its own line names.
  const bothNeeded = cards === 'either' ? neededFor(outs, unseen, 2) : undefined;
  const multiple =
    potOf(pot) ?? (pots && settledPot(pots, bothNeeded ? [needed, bothNeeded] : [needed]));
  const steps = potSteps(Math.max(needed, multiple ?? 0));
  // The first price the slider offers that calls, on the priced cards and on both.
  const callsFrom = (breakEven: number) => steps.find((step) => step >= breakEven)!;
  // With more than one group, the row for how many outs win states that one.
  const line = conditionWords({ ...conditions, cardsWin: groups.length === 1 });
  return (
    <>
      <PotSlider multiple={multiple} steps={steps} needed={needed} />
      {multiple === undefined ? (
        <Note>
          {`${potFlipWords('call', callsFrom(needed))}, ${conditionWords({ ...conditions, cardsWin: true }, 'if')}.`}
          {bothNeeded !== undefined && ` ${bothCardsWords(callsFrom(bothNeeded))}`}
        </Note>
      ) : (
        <AnswerPanel
          decision={decideDraw({
            outs,
            unseen,
            multiple,
            potSteps: steps,
            winningSteps: winningSteps(groups),
            cards,
          })}
          wording={handWording(groups)}
        >
          {line && (
            <Text role="bodySm" style={{ color: brand('textSecondary') }}>
              {line}.
            </Text>
          )}
        </AnswerPanel>
      )}
    </>
  );
}

/** Where a call that sees both cards starts to pay, before the pot is set. */
function bothCardsWords(multiple: number): string {
  return `${multipleText(multiple)}× is enough if you see both cards.`;
}

const styles = StyleSheet.create({
  count: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  outs: { fontSize: 28, fontWeight: '800' },
  groups: { flexShrink: 1 },
});
