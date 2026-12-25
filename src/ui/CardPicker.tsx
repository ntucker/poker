import { Pressable, Text } from '@reactive/silk-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SUITS, type Card, type Rank, type Suit } from '../hands/cards';
import { holds } from '../hands/exactCards';
import { RankPad } from '../hands/ui/RankPad';
import { useBrand } from '../theme/useBrand';
import { cardLabel, SUIT_GLYPH, SUIT_NAME } from './PlayingCard';

export interface CardPickerProps {
  /** Cards already dealt: they can't be picked again. */
  readonly taken: readonly Card[];
  readonly onPick: (card: Card) => void;
}

/** Picks one exact card: a rank, then a suit. Cards already dealt are shown disabled. */
export function CardPicker({ taken, onPick }: CardPickerProps) {
  const [rank, setRank] = useState<Rank>();
  const isTaken = (r: Rank, suit: Suit) => holds(taken, { rank: r, suit });
  return (
    <View style={styles.picker}>
      <RankPad
        picked={(r) => r === rank}
        disabled={(r) => SUITS.every((suit) => isTaken(r, suit))}
        onPick={(r) => setRank(r === rank ? undefined : r)}
      />
      <SuitKeys
        rank={rank}
        disabled={(suit) => !rank || isTaken(rank, suit)}
        onPick={(suit) => {
          if (!rank) return;
          setRank(undefined);
          onPick({ rank, suit });
        }}
      />
    </View>
  );
}

export interface SuitKeysProps {
  /** The rank the suit is for, once known: each key then names the whole card. */
  readonly rank: Rank | undefined;
  readonly disabled: (suit: Suit) => boolean;
  readonly onPick: (suit: Suit) => void;
}

/** The four suits as keys, for a card whose rank is picked or already known. */
export function SuitKeys({ rank, disabled, onPick }: SuitKeysProps) {
  return (
    <View role="group" aria-label="Suit" style={styles.suits}>
      {SUITS.map((suit) => (
        <SuitKey
          key={suit}
          suit={suit}
          rank={rank}
          disabled={disabled(suit)}
          onPress={() => onPick(suit)}
        />
      ))}
    </View>
  );
}

interface SuitKeyProps {
  readonly suit: Suit;
  /** The rank picked first; the key names the whole card once there is one. */
  readonly rank: Rank | undefined;
  readonly disabled: boolean;
  readonly onPress: () => void;
}

function SuitKey({ suit, rank, disabled, onPress }: SuitKeyProps) {
  const brand = useBrand();
  return (
    <Pressable
      role="button"
      aria-label={rank ? cardLabel({ rank, suit }) : SUIT_NAME[suit]}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.suit,
        { backgroundColor: brand('cardFace'), borderColor: brand('cardEdge') },
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.glyph, { color: brand(SUIT_NAME[suit]) }]}>{SUIT_GLYPH[suit]}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  picker: { gap: 8 },
  suits: { flexDirection: 'row', gap: 6 },
  suit: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: { fontSize: 24, fontWeight: '800' },
  disabled: { opacity: 0.35 },
});
