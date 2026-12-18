import { Pressable } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { cardLabel, PlayingCard } from '../../ui/PlayingCard';
import type { Card } from '../cards';

/** Where the cards sit, which sets their size. */
export type BoardCardsSize = 'board' | 'list';

const WIDTH: Record<BoardCardsSize, number> = {
  /** The board being picked or answered, beside the player's hand. */
  board: 44,
  /** A list of cards in an answer, such as the outs; wraps onto more rows. */
  list: 28,
};

export interface BoardCardsProps {
  /** The cards, or nothing for an empty slot waiting for one. */
  readonly cards: readonly (Card | undefined)[];
  readonly size: BoardCardsSize;
  /** Tapping a card hands back its place; leave out for cards that can't be taken back. */
  readonly onRemove?: (index: number) => void;
  /** Tapping an empty slot asks for its card; leave out for slots that aren't filled by a tap. */
  readonly onEmpty?: () => void;
}

/** Cards laid flat in a row, face up, as the board lies on the table. */
export function BoardCards({ cards, size, onRemove, onEmpty }: BoardCardsProps) {
  const width = WIDTH[size];
  return (
    <View style={[styles.row, { gap: width * 0.12 }]}>
      {cards.map((card, i) => {
        // A card keeps its key when an earlier one is put back.
        const key = card ? card.rank + card.suit : `slot ${i}`;
        const drawn = <PlayingCard card={card} width={width} />;
        const onPress = card ? onRemove && (() => onRemove(i)) : onEmpty;
        return onPress ? (
          <Pressable
            key={key}
            role="button"
            aria-label={card ? `Put back the ${cardLabel(card)}` : 'Add a board card'}
            onPress={onPress}
            style={styles.press}
          >
            {drawn}
          </Pressable>
        ) : (
          <View key={key}>{drawn}</View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  press: { borderRadius: 8 },
});
