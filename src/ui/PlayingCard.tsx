import { Text } from '@reactive/silk-native';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { rankText, type Card, type Suit } from '../hands/cards';
import { useBrand } from '../theme/useBrand';

/** Each suit's symbol, forced to text style so no phone draws it as an emoji. */
export const SUIT_GLYPH: Record<Suit, string> = {
  s: '♠︎',
  h: '♥︎',
  d: '♦︎',
  c: '♣︎',
};

/** Each suit's name, which is also the brand colour its ink is printed in. */
export const SUIT_NAME = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' } as const;
const FACE_NAME: Partial<Record<Card['rank'], string>> = {
  A: 'Ace',
  K: 'King',
  Q: 'Queen',
  J: 'Jack',
};

/** How a screen reader says a card: "7 of spades", "King of hearts". */
export function cardLabel(card: Card): string {
  return `${FACE_NAME[card.rank] ?? rankText(card.rank)} of ${SUIT_NAME[card.suit]}`;
}

export interface PlayingCardProps {
  /** The card, or nothing for an empty slot waiting for one. */
  readonly card: Card | undefined;
  /** Width in points; the height keeps a card's proportions. */
  readonly width: number;
  /** Degrees to turn it, for a fanned hand. */
  readonly tilt?: number;
  readonly style?: ViewStyle;
}

/** A cream playing card with its index in the corner and a large suit, or an empty slot. */
export function PlayingCard({ card, width, tilt = 0, style }: PlayingCardProps) {
  const brand = useBrand();
  const box: ViewStyle = {
    width,
    height: Math.round(width * 1.385),
    borderRadius: width * 0.14,
    transform: [{ rotate: `${tilt}deg` }],
  };
  if (!card) {
    return (
      <View
        style={[box, styles.slot, { borderColor: brand('line') }, style]}
        aria-hidden
        importantForAccessibility="no-hide-descendants"
      />
    );
  }
  const ink = { color: brand(SUIT_NAME[card.suit]) };
  const rank = rankText(card.rank);
  const glyph = SUIT_GLYPH[card.suit];
  // Small cards, in a result panel, show rank over suit in the middle.
  const compact = width < 60;
  const corner = (
    <>
      <Text style={[styles.ink, ink, { fontSize: width * 0.28 }]}>{rank}</Text>
      <Text style={[styles.ink, ink, { fontSize: width * 0.19 }]}>{glyph}</Text>
    </>
  );
  return (
    <View
      role="img"
      aria-label={cardLabel(card)}
      style={[
        box,
        styles.face,
        {
          backgroundColor: brand('cardFace'),
          borderColor: brand('cardEdge'),
          boxShadow: `0 6px 14px ${brand('shadow', 0.35)}`,
        },
        style,
      ]}
    >
      {/* The card's label says it; the printing on its face is drawing. */}
      <View aria-hidden style={styles.print}>
        {compact ? (
          <View style={styles.middle}>
            <Text style={[styles.ink, ink, { fontSize: width * 0.44 }]}>{rank}</Text>
            <Text style={[styles.ink, ink, { fontSize: width * 0.44 }]}>{glyph}</Text>
          </View>
        ) : (
          <>
            <View style={[styles.corner, { left: width * 0.09, top: width * 0.06 }]}>{corner}</View>
            <View
              style={[styles.corner, styles.flipped, { right: width * 0.09, bottom: width * 0.06 }]}
            >
              {corner}
            </View>
            <View style={styles.middle}>
              <Text style={[styles.ink, ink, { fontSize: width * 0.54 }]}>{glyph}</Text>
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { borderWidth: 1.5, borderStyle: 'dashed' },
  face: { borderWidth: 1 },
  print: { flex: 1 },
  corner: { position: 'absolute', alignItems: 'center' },
  flipped: { transform: [{ rotate: '180deg' }] },
  middle: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
  ink: { fontWeight: '800', lineHeight: undefined, includeFontPadding: false },
});
