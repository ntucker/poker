import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useSearchParam } from '../../navigation/useSearchParam';
import { CardPicker } from '../../ui/CardPicker';
import { SectionLabel } from '../../ui/SectionLabel';
import type { Card } from '../cards';
import { formatCards, parseCards } from '../exactCards';
import { BoardCards } from './BoardCards';
import { HandCards } from './HandCards';

const FLOP = 3;

/** The exact cards picked on this page: the player's in `hole`, the board in `board`. */
export interface DealParams {
  readonly hole: readonly Card[];
  readonly board: readonly Card[];
  readonly setCards: (hole: readonly Card[], board: readonly Card[]) => void;
}

export function useDealParams(): DealParams {
  const router = useRouter();
  return {
    hole: parseCards(useSearchParam('hole')),
    board: parseCards(useSearchParam('board')),
    setCards: (hole, board) =>
      router.setParams({
        hole: formatCards(hole) || undefined,
        board: formatCards(board) || undefined,
      }),
  };
}

export interface DealPickerProps extends DealParams {
  /** The most board cards the screen answers on: 4 to price the river card, 5 on the river. */
  readonly boardCards: 4 | 5;
}

/**
 * The player's two cards and the board, each put back with a tap, and the picker for the next
 * card while one is missing.
 */
export function DealPicker({ hole, board, setCards, boardCards }: DealPickerProps) {
  const pick = (card: Card) =>
    hole.length < 2 ? setCards([...hole, card], board) : setCards(hole, [...board, card]);
  const prompt = pickPrompt(hole.length, board.length, boardCards);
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

/** What to pick next, or nothing once the board is down. */
function pickPrompt(holeCards: number, boardCards: number, most: number): string | undefined {
  if (holeCards < 2) return 'Pick your two cards';
  // Only a link can hold more cards than this; they show above, to be put back.
  if (holeCards > 2 || boardCards >= most) return undefined;
  if (boardCards < FLOP) return 'Pick the flop';
  return boardCards === FLOP ? 'Add the turn card' : 'Add the river card';
}

function without(cards: readonly Card[], index: number): readonly Card[] {
  return cards.filter((_, i) => i !== index);
}

const styles = StyleSheet.create({
  deal: { flexDirection: 'row', gap: 20, flexWrap: 'wrap' },
  part: { gap: 6 },
});
