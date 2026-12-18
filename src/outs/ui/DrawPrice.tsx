import { Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { BoardCards } from '../../hands/ui/BoardCards';
import { potOf, potSteps } from '../../price/price';
import { PotSlider } from '../../price/ui/PotSlider';
import { potFlipWords } from '../../price/ui/words';
import { useBrand } from '../../theme/useBrand';
import { Felt } from '../../ui/Felt';
import { Note } from '../../ui/Note';
import { outsCount, winningSteps, type OutGroup } from '../count';
import { decideDraw, neededFor, type CardsSeen } from '../decide';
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
  /** Where the slider starts while the pot is not set; unset when left out. */
  readonly start?: number;
  /** The cards the call sees, when known; else the next card is priced. */
  readonly cards?: CardsSeen;
  /** Whether the call may see both cards: then a line says so where that changes the answer. */
  readonly maySeeBoth?: boolean;
  /** What the answer assumes besides "these cards win". */
  readonly conditions?: Omit<Conditions, 'cardsWin'>;
}

/** The price as the pot in calls, set on a slider, and the answer once it is set. */
export function DrawPrice({
  groups,
  unseen,
  pot,
  start,
  cards,
  maySeeBoth,
  conditions,
}: DrawPriceProps) {
  const brand = useBrand();
  const multiple = potOf(pot) ?? start;
  const outs = outsCount(groups);
  const needed = neededFor(outs, unseen, cards);
  const steps = potSteps(Math.max(needed, multiple ?? 0));
  // With more than one group, the row for how many outs win states that one.
  const line = conditionWords({ ...conditions, cardsWin: groups.length === 1 });
  return (
    <>
      <PotSlider multiple={multiple} steps={steps} needed={needed} />
      {multiple === undefined ? (
        <Note>
          {/* The first price the slider offers that calls. */}
          {potFlipWords(
            'call',
            steps.find((step) => step >= needed)!,
          )}
          , {conditionWords({ ...conditions, cardsWin: true }, 'if')}.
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
            maySeeBoth,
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

const styles = StyleSheet.create({
  count: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  outs: { fontSize: 28, fontWeight: '800' },
  groups: { flexShrink: 1 },
});
