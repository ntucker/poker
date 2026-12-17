import { Field, Input, Text } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { DECK, type Card } from '../../hands/cards';
import type { Category } from '../../hands/math/evaluate';
import { dealOf, formatCards, parseCards, type Deal } from '../../hands/exactCards';
import { BoardCards } from '../../hands/ui/BoardCards';
import { HandCards } from '../../hands/ui/HandCards';
import { useSearchParam } from '../../navigation/useSearchParam';
import { outsCount, outsOf, type OutGroup } from '../../outs/count';
import { decideDraw, neededOn } from '../../outs/decide';
import { amountOf, multipleOf } from '../../outs/price';
import {
  CATEGORY_NAME,
  callsFrom,
  groupsWords,
  handWording,
  multipleText,
} from '../../outs/ui/handWording';
import { useBrand } from '../../theme/useBrand';
import { CardPicker } from '../../ui/CardPicker';
import { Felt } from '../../ui/Felt';
import { SectionLabel } from '../../ui/SectionLabel';

/** The flop or the turn: the street's next card is the one priced. */
const BOARD_LENGTHS = [3, 4];
const MOST_ON_BOARD = 4;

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
            cards={[hole[0], hole[1]]}
            onRemove={(i) => setCards(without(hole, i), board)}
          />
        </View>
        <View style={styles.part}>
          <SectionLabel>Board</SectionLabel>
          <BoardCards
            size="board"
            cards={Array.from({ length: Math.max(3, board.length) }, (_, i) => board[i])}
            onRemove={(i) => setCards(hole, without(board, i))}
          />
        </View>
      </View>
      {deal && <DealAnswer deal={deal} />}
      {prompt && (
        <>
          <SectionLabel>{prompt}</SectionLabel>
          <CardPicker taken={[...hole, ...board]} onPick={pick} />
        </>
      )}
    </>
  );
}

/** What to pick next, or nothing once the turn is down. */
function pickPrompt(holeCards: number, boardCards: number): string | undefined {
  if (holeCards < 2) return 'Pick your two cards';
  if (boardCards < 3) return 'Pick the flop';
  return boardCards < MOST_ON_BOARD ? 'Add the turn card' : undefined;
}

function without(cards: readonly Card[], index: number): readonly Card[] {
  return cards.filter((_, i) => i !== index);
}

/** A made hand, no outs, or the outs and the price that calls them. */
function DealAnswer({ deal }: { deal: Deal }) {
  const outs = outsOf(deal);
  if (outs.kind === 'made') {
    return <Note>You have {CATEGORY_NAME[outs.category]}. There is nothing to draw to.</Note>;
  }
  if (outs.groups.length === 0) {
    return <Note>No card improves your hand. The outs can’t say whether you are ahead.</Note>;
  }
  return (
    <>
      <OutsFound groups={outs.groups} holding={outs.category} />
      <Price groups={outs.groups} unseen={DECK.length - deal.hole.length - deal.board.length} />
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
function OutsFound({ groups, holding }: { groups: readonly OutGroup[]; holding: Category }) {
  const brand = useBrand();
  const made = holding !== 'high-card';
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
      {made && (
        <Text role="bodySm" style={{ color: brand('textSecondary') }}>
          You have {CATEGORY_NAME[holding]} already: these are the cards that improve it.
        </Text>
      )}
    </Felt>
  );
}

/** The two amounts on the table, and the answer once both are in. */
function Price({ groups, unseen }: { groups: readonly OutGroup[]; unseen: number }) {
  const brand = useBrand();
  const router = useRouter();
  const potParam = useSearchParam('pot');
  const callParam = useSearchParam('call');
  const multiple = multipleOf(amountOf(potParam), amountOf(callParam));
  const outs = outsCount(groups);
  const alone = multiple === undefined ? undefined : strongestAlone(groups, unseen, multiple);
  return (
    <>
      <View style={styles.price}>
        <Amount
          label="Pot"
          param={potParam}
          onChange={(pot) => router.setParams({ pot: pot || undefined })}
        />
        <Amount
          label="Your call"
          param={callParam}
          onChange={(call) => router.setParams({ call: call || undefined })}
        />
      </View>
      {multiple === undefined ? (
        <Note>
          Call when the pot is {multipleText(callsFrom(neededOn(outs, unseen)))}× your call or more,
          if these cards win.
        </Note>
      ) : (
        <AnswerPanel
          decision={decideDraw({ outs, unseen, multiple })}
          wording={handWording(unseen)}
        >
          <Text role="bodySm" style={{ color: brand('textSecondary') }}>
            If these cards win.{alone && ` ${alone}`}
          </Text>
        </AnswerPanel>
      )}
    </>
  );
}

/**
 * The best group's own answer, for when the weaker outs may not win (an ace pairs A♥9♥ but
 * loses to a king); only when it differs from the answer for every out.
 */
function strongestAlone(
  groups: readonly OutGroup[],
  unseen: number,
  multiple: number,
): string | undefined {
  const [best, ...weaker] = groups;
  if (!best || weaker.length === 0) return undefined;
  const all = decideDraw({ outs: outsCount(groups), unseen, multiple }).verdict.action;
  const alone = decideDraw({ outs: best.cards.length, unseen, multiple }).verdict.action;
  return alone === all ? undefined : `If only ${CATEGORY_NAME[best.category]} wins: ${alone}.`;
}

interface AmountProps {
  readonly label: string;
  readonly param: string | undefined;
  readonly onChange: (text: string) => void;
}

/** One amount read off the table, in chips or money: only the ratio of the two matters. */
function Amount({ label, param, onChange }: AmountProps) {
  // The typed text leads, so a half-typed "1." isn't replaced by the param it saves.
  const [text, setText] = useState<string>();
  return (
    <Field.Root style={styles.amount}>
      <Field.Label>{label}</Field.Label>
      <Input
        value={text ?? param ?? ''}
        inputMode="decimal"
        keyboardType="decimal-pad"
        onChangeText={(next) => {
          setText(next);
          onChange(next);
        }}
      />
    </Field.Root>
  );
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
