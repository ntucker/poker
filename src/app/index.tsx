import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { parseCards } from '../poker/cards';
import { Body, CardRow, H1, Screen, colors } from '../ui/kit';

const MODES = [
  {
    href: '/preflop',
    title: 'Pre-flop: which hands to play',
    body: 'Get dealt a hand, a seat and the action so far. Choose fold, call or raise, and see why. Focuses on the tricky medium hands like QJ, 65s and 33.',
    cards: 'Qs Jd',
  },
  {
    href: '/draws',
    title: 'Post-flop: is the draw worth it?',
    body: 'Count your outs, estimate the chance to hit, then decide whether a bet is worth calling. Also learn how big to bet against someone else’s draw.',
    cards: '9h 8h',
  },
  {
    href: '/cheatsheet',
    title: 'Cheat sheet',
    body: 'Outs, odds and pot-odds tables to glance at between hands.',
    cards: 'Ac Kc',
  },
] as const;

export default function Home() {
  return (
    <Screen>
      <H1>Learn the two decisions that cost the most chips.</H1>
      <Body muted>Short drills with instant feedback. No sign-up, no real money.</Body>
      {MODES.map((m) => (
        <Link key={m.href} href={m.href} asChild>
          <Pressable style={styles.mode}>
            <CardRow cards={parseCards(m.cards)} size="sm" />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.title}>{m.title}</Text>
              <Text style={styles.body}>{m.body}</Text>
            </View>
          </Pressable>
        </Link>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  mode: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    backgroundColor: colors.feltDark,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  title: { color: colors.gold, fontSize: 18, fontWeight: '800' },
  body: { color: colors.chalk, fontSize: 15, lineHeight: 21 },
});
