import { Pressable } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { cardLabel, PlayingCard } from '../../ui/PlayingCard';
import { cardsOf, type Card, type Hand } from '../cards';

/** Where the hand sits, which sets the card size. */
export type HandCardsSize = 'deal' | 'panel' | 'inline';

const WIDTH: Record<HandCardsSize, number> = {
  /** The hand being looked up or answered: the screen's main object. */
  deal: 78,
  /** Beside a verdict chip. */
  panel: 40,
  /** In a line of text, such as a list row; also beside a board, whose cards are this size. */
  inline: 28,
};

export type HandCardsProps = {
  readonly size: HandCardsSize;
  /** Tapping a card hands back its place; leave out for cards that can't be taken back. */
  readonly onRemove?: (index: number) => void;
} & (
  | {
      /** One of the 169 starting hands, drawn as two cards that show if it is suited. */
      readonly hand: Hand;
      readonly cards?: never;
    }
  | {
      /** The exact cards, or empty slots for cards not picked or dealt yet. */
      readonly cards: readonly (Card | undefined)[];
      readonly hand?: never;
    }
);

/** How every screen shows a hand: two cards fanned as if held, never a code like "T9s". */
export function HandCards({ size, onRemove, ...shown }: HandCardsProps) {
  const width = WIDTH[size];
  const cards = shown.hand ? cardsOf(shown.hand) : shown.cards;
  return (
    <View style={[styles.row, size === 'inline' ? styles.tight : styles.loose]}>
      {cards.map((card, i) => {
        const drawn = <PlayingCard card={card} width={width} tilt={i === 0 ? -6 : 6} />;
        return (
          <View key={i} style={i > 0 && { marginLeft: -width * 0.1 }}>
            {onRemove && card ? (
              <Pressable
                role="button"
                aria-label={`Put back the ${cardLabel(card)}`}
                onPress={() => onRemove(i)}
                style={styles.press}
              >
                {drawn}
              </Pressable>
            ) : (
              drawn
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center' },
  loose: { paddingTop: 10, paddingBottom: 6 },
  // Tilted cards poke out a little; a list row needs only that much room.
  tight: { paddingVertical: 3 },
  press: { borderRadius: 12 },
});
