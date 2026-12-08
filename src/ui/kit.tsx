import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { type Card, SUIT_SYMBOL } from '../poker/cards';

export const colors = {
  felt: '#0f5132',
  feltDark: '#0a3622',
  rail: '#3b2314',
  chalk: '#f8f5ec',
  muted: '#b8cfc2',
  gold: '#e0b44c',
  good: '#4ade80',
  bad: '#f87171',
  red: '#c0262d',
  ink: '#1c1c1c',
  raise: '#d9534f',
  call: '#e0b44c',
  fold: '#3d5a4a',
};

export function Screen({ children }: { children: ReactNode }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.screenContent}>
      <View style={styles.column}>{children}</View>
    </ScrollView>
  );
}

export function Panel({ children }: { children: ReactNode }) {
  return <View style={styles.panel}>{children}</View>;
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={styles.h1}>{children}</Text>;
}

export function H2({ children }: { children: ReactNode }) {
  return <Text style={styles.h2}>{children}</Text>;
}

export function Body({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[styles.body, muted && { color: colors.muted }]}>{children}</Text>;
}

export function PlayingCard({ card, size = 'md' }: { card: Card; size?: 'sm' | 'md' }) {
  const red = card.suit === 'h' || card.suit === 'd';
  const big = size === 'md';
  return (
    <View
      accessibilityLabel={`${card.rank} of ${card.suit}`}
      style={[styles.card, big ? styles.cardMd : styles.cardSm]}
    >
      <Text style={[styles.cardText, { color: red ? colors.red : colors.ink, fontSize: big ? 26 : 18 }]}>
        {card.rank === 'T' ? '10' : card.rank}
      </Text>
      <Text style={{ color: red ? colors.red : colors.ink, fontSize: big ? 24 : 16 }}>
        {SUIT_SYMBOL[card.suit]}
      </Text>
    </View>
  );
}

export function CardRow({ cards, size }: { cards: Card[]; size?: 'sm' | 'md' }) {
  return (
    <View style={styles.cardRow}>
      {cards.map((c) => (
        <PlayingCard key={c.rank + c.suit} card={c} size={size} />
      ))}
    </View>
  );
}

export type ChoiceState = 'idle' | 'right' | 'wrong' | 'dim';

export function Choice({
  label,
  onPress,
  state = 'idle',
  disabled,
}: {
  label: string;
  onPress: () => void;
  state?: ChoiceState;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.choice,
        state === 'right' && { backgroundColor: colors.good, borderColor: colors.good },
        state === 'wrong' && { backgroundColor: colors.bad, borderColor: colors.bad },
        state === 'dim' && { opacity: 0.45 },
        pressed && { transform: [{ scale: 0.97 }] },
      ]}
    >
      <Text
        style={[styles.choiceText, (state === 'right' || state === 'wrong') && { color: colors.ink }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ChoiceRow({ children }: { children: ReactNode }) {
  return <View style={styles.choiceRow}>{children}</View>;
}

export function PrimaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.primary}>
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

export function Pill({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: color }]}>
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

export function pct(x: number, digits = 0): string {
  return `${(x * 100).toFixed(digits)}%`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.felt },
  screenContent: { padding: 16, paddingBottom: 48, alignItems: 'center' },
  column: { width: '100%', maxWidth: 640, gap: 14 },
  panel: {
    backgroundColor: colors.feltDark,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: '#1d6b45',
  },
  h1: { color: colors.chalk, fontSize: 28, fontWeight: '800' },
  h2: { color: colors.gold, fontSize: 18, fontWeight: '700' },
  body: { color: colors.chalk, fontSize: 16, lineHeight: 23 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  cardMd: { width: 56, height: 80 },
  cardSm: { width: 42, height: 60 },
  cardText: { fontWeight: '800' },
  cardRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  choice: {
    flexGrow: 1,
    minWidth: 88,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: 'center',
  },
  choiceText: { color: colors.chalk, fontSize: 17, fontWeight: '700' },
  primary: {
    backgroundColor: colors.gold,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryText: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  pill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { color: colors.ink, fontWeight: '700', fontSize: 13 },
});
