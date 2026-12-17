import { Slider, Text, useSliderMarkStyle } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import type { Card } from '../../hands/cards';
import { dealOf, formatCards, parseCards, type Deal } from '../../hands/exactCards';
import { BoardCards } from '../../hands/ui/BoardCards';
import { HandCards } from '../../hands/ui/HandCards';
import { useSearchParam } from '../../navigation/useSearchParam';
import { outsCount, outsOf, winningSteps, type OutGroup } from '../../outs/count';
import { decideDraw } from '../../outs/decide';
import { unseenWith } from '../../outs/draws';
import { multipleNeededOn, POT_STEP, potOf, potSteps } from '../../outs/price';
import { CATEGORY_NAME, groupsWords, handWording, multipleText } from '../../outs/ui/handWording';
import { useBrand } from '../../theme/useBrand';
import { CardPicker } from '../../ui/CardPicker';
import { Felt } from '../../ui/Felt';
import { SectionLabel } from '../../ui/SectionLabel';

/** The flop or the turn: the street's next card is the one priced. */
const FLOP = 3;
const TURN = 4;
const BOARD_LENGTHS = [FLOP, TURN];

/** My hand: pick the cards, enter the price, and see the outs and whether to call. */
export default function MyHand() {
  const router = useRouter();
  const hole = parseCards(useSearchParam('hole'));
  const board = parseCards(useSearchParam('board'));
  const deal = dealOf(hole, board, BOARD_LENGTHS);
  const setCards = (nextHole: readonly Card[], nextBoard: readonly Card[]) =>
    router.setParams({
      hole: formatCards(nextHole) || undefined,
      board: formatCards(nextBoard) || undefined,
    });
  const pick = (card: Card) =>
    hole.length < 2 ? setCards([...hole, card], board) : setCards(hole, [...board, card]);
  const prompt = pickPrompt(hole.length, board.length);

  return (
    <>
      <View style={styles.deal}>
        <View style={styles.part}>
          <SectionLabel>Your hand</SectionLabel>
          <HandCards
            size="panel"
            cards={hole.length > 2 ? hole : [hole[0], hole[1]]}
            onRemove={(i) => setCards(without(hole, i), board)}
          />
        </View>
        <View style={styles.part}>
          <SectionLabel>Board</SectionLabel>
          <BoardCards
            size="board"
            cards={Array.from({ length: Math.max(FLOP, board.length) }, (_, i) => board[i])}
            onRemove={(i) => setCards(hole, without(board, i))}
          />
        </View>
      </View>
      {deal && <DealAnswer deal={deal} />}
      {prompt && (
        <>
          <SectionLabel>{prompt}</SectionLabel>
          {/* Keyed by the cards, so a rank picked for one slot doesn't carry over to another. */}
          <CardPicker
            key={formatCards([...hole, ...board])}
            taken={[...hole, ...board]}
            onPick={pick}
          />
        </>
      )}
    </>
  );
}

/** What to pick next, or nothing once the turn is down. */
function pickPrompt(holeCards: number, boardCards: number): string | undefined {
  if (holeCards < 2) return 'Pick your two cards';
  // Only a link can hold more cards than this; they show above, to be put back.
  if (holeCards > 2 || boardCards > TURN) return undefined;
  if (boardCards < FLOP) return 'Pick the flop';
  return boardCards < TURN ? 'Add the turn card' : undefined;
}

function without(cards: readonly Card[], index: number): readonly Card[] {
  return cards.filter((_, i) => i !== index);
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

function Note({ children }: { children: React.ReactNode }) {
  const brand = useBrand();
  return (
    <Felt>
      <Text role="body" style={{ color: brand('text') }}>
        {children}
      </Text>
    </Felt>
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

/** The slider's left end, before any pot: a pot holds at least the call. */
const UNSET = 1 - POT_STEP;

/** A line on the pot slider at the exact break-even. */
function CallMark({ at }: { at: number }) {
  const brand = useBrand();
  const markStyle = useSliderMarkStyle();
  return (
    <View
      pointerEvents="none"
      style={[styles.mark, { backgroundColor: brand('accent') }, markStyle(at, -1.5)]}
    />
  );
}

interface PotSliderProps {
  readonly multiple: number | undefined;
  readonly steps: readonly number[];
  readonly needed: number;
}

/**
 * The pot as a multiple of the call, kept in the search param `pot`, with a mark at the exact
 * break-even. Its left end is "not set": the thumb starts there, so any pot is a change.
 */
function PotSlider({ multiple, steps, needed }: PotSliderProps) {
  const brand = useBrand();
  const router = useRouter();
  // The thumb's value while it slides; the param changes once, when the slide ends.
  const [sliding, setSliding] = useState<number>();
  const value = sliding ?? multiple ?? UNSET;
  const set = value >= 1;
  return (
    <View style={styles.pot}>
      <Text role="label" style={{ color: brand('text') }}>
        {set ? `Pot ${multipleText(value)}× your call` : 'Slide to the pot, counted in your calls'}
      </Text>
      <Slider
        min={UNSET}
        max={steps.at(-1)!}
        step={POT_STEP}
        value={[value]}
        thumbLabels={['Pot, in calls']}
        thumbValueText={[set ? `${multipleText(value)} times your call` : 'not set']}
        onValueChange={([next]) => setSliding(next)}
        onValueCommit={([next]) => {
          setSliding(undefined);
          router.setParams({ pot: next! >= 1 ? String(next) : undefined });
        }}
      >
        {/* Below one call every pot calls, so the mark sits at the slider's first pot. */}
        <CallMark at={Math.max(needed, 1)} />
      </Slider>
    </View>
  );
}

const styles = StyleSheet.create({
  deal: { flexDirection: 'row', gap: 20, flexWrap: 'wrap' },
  part: { gap: 6 },
  count: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  outs: { fontSize: 28, fontWeight: '800' },
  groups: { flexShrink: 1 },
  pot: { gap: 6 },
  mark: { position: 'absolute', top: -6, bottom: -6, width: 3, borderRadius: 2 },
});
