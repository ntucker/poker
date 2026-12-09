import { Pressable } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { cardLabel, PlayingCard } from '../../ui/PlayingCard';
import type { Card } from '../cards';

export interface FannedCardsProps {
  readonly cards: readonly (Card | undefined)[];
  readonly width?: number;
  /** Tapping a card hands back its place; leave out for cards that can't be taken back. */
  readonly onRemove?: (index: number) => void;
}

/** Two hole cards, fanned as if held. */
export function FannedCards({ cards, width = 78, onRemove }: FannedCardsProps) {
  return (
    <View style={styles.row}>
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
  row: { flexDirection: 'row', justifyContent: 'center', paddingTop: 10, paddingBottom: 6 },
  press: { borderRadius: 12 },
});
