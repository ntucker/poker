import { Field, Input, Text } from '@reactive/silk-native';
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
import { decideDraw, neededOn } from '../../outs/decide';
import { unseenWith, upToTenth } from '../../outs/draws';
import { amountOf, multipleOf } from '../../outs/price';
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
    return <Note>No card improves your hand.</Note>;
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

/** The two amounts on the table, and the answer once both are in. */
function Price({ groups, unseen }: { groups: readonly OutGroup[]; unseen: number }) {
  const brand = useBrand();
  const multiple = multipleOf(amountOf(useSearchParam('pot')), amountOf(useSearchParam('call')));
  const outs = outsCount(groups);
  return (
    <>
      <View style={styles.price}>
        <Amount label="Pot" name="pot" />
        <Amount label="Your call" name="call" />
      </View>
      {multiple === undefined ? (
        <Note>
          Call when the pot is {multipleText(upToTenth(neededOn(outs, unseen)))}× your call or more,
          if these cards win.
        </Note>
      ) : (
        <AnswerPanel
          decision={decideDraw({ outs, unseen, multiple, winningSteps: winningSteps(groups) })}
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

/**
 * One amount read off the table, in chips or money, kept in the search param `name`: only the
 * ratio of the two amounts matters.
 */
function Amount({ label, name }: { label: string; name: 'pot' | 'call' }) {
  const router = useRouter();
  const param = useSearchParam(name);
  const [typed, setTyped] = useState<Typed>();
  // The param trails fast typing, so the typed text shows while the param is one this field
  // passed through; a param from anywhere else (a link, going back) replaces it.
  const ours = typed?.params.includes(param);
  return (
    <Field.Root style={styles.amount}>
      <Field.Label>{label}</Field.Label>
      <Input
        value={(ours ? typed?.text : param) ?? ''}
        inputMode="decimal"
        keyboardType="decimal-pad"
        onChangeText={(text) => {
          const next = text || undefined;
          setTyped({ text, params: [...(ours ? typed!.params : [param]), next] });
          router.setParams({ [name]: next });
        }}
      />
    </Field.Root>
  );
}

/** What was typed in an amount, and every param value since typing began there. */
interface Typed {
  readonly text: string;
  readonly params: readonly (string | undefined)[];
}

const styles = StyleSheet.create({
  deal: { flexDirection: 'row', gap: 20, flexWrap: 'wrap' },
  part: { gap: 6 },
  count: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  outs: { fontSize: 28, fontWeight: '800' },
  groups: { flexShrink: 1 },
  price: { flexDirection: 'row', gap: 12 },
  amount: { flex: 1, gap: 4 },
});
