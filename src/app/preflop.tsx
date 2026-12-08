import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { type Card, type Rng, fullDeck, shuffle } from '../poker/cards';
import { allHandCodes, handCode } from '../poker/hands';
import {
  type Action,
  type Position,
  type Situation,
  POSITION_LABEL,
  SITUATION_LABEL,
  explain,
  recommend,
  tier,
} from '../poker/preflop';
import {
  Body,
  CardRow,
  Choice,
  ChoiceRow,
  H2,
  Panel,
  Pill,
  PrimaryButton,
  Screen,
  colors,
} from '../ui/kit';

const POSITIONS: Position[] = ['early', 'middle', 'late', 'smallBlind', 'bigBlind'];
const SITUATIONS: Situation[] = ['unopened', 'limpers', 'raised'];
const ACTIONS: { action: Action; label: string }[] = [
  { action: 'fold', label: 'Fold' },
  { action: 'call', label: 'Call / Check' },
  { action: 'raise', label: 'Raise' },
];
const TIER_COLOR = { premium: colors.gold, strong: '#93c5fd', medium: '#fbbf24', weak: '#9ca3af' };

interface Spot {
  cards: Card[];
  position: Position;
  situation: Situation;
}

function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

function dealSpot(mediumOnly: boolean, rng: Rng = Math.random): Spot {
  for (;;) {
    const [a, b] = shuffle(fullDeck(), rng);
    const code = handCode(a, b);
    if (mediumOnly && tier(code) !== 'medium') continue;
    const position = pick(POSITIONS, rng);
    const situation = pick(SITUATIONS, rng);
    // "Folded to the big blind" has no decision to make, so skip it.
    if (position === 'bigBlind' && situation === 'unopened') continue;
    return { cards: [a, b], position, situation };
  }
}

export default function Preflop() {
  const [mediumOnly, setMediumOnly] = useState(true);
  const [spot, setSpot] = useState(() => dealSpot(true));
  const [answer, setAnswer] = useState<Action | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });

  const code = handCode(spot.cards[0], spot.cards[1]);
  const correct = recommend(code, spot.position, spot.situation);
  const handTier = tier(code);

  function choose(action: Action) {
    if (answer) return;
    setAnswer(action);
    setScore((s) => ({ right: s.right + (action === correct ? 1 : 0), total: s.total + 1 }));
  }

  function next(medium = mediumOnly) {
    setSpot(dealSpot(medium));
    setAnswer(null);
  }

  return (
    <Screen>
      <View style={styles.topRow}>
        <Text style={styles.score}>
          Score {score.right}/{score.total}
        </Text>
        <View style={styles.toggle}>
          <Text style={styles.toggleText}>Medium hands only</Text>
          <Switch
            value={mediumOnly}
            onValueChange={(v) => {
              setMediumOnly(v);
              next(v);
            }}
            trackColor={{ true: colors.gold, false: colors.fold }}
          />
        </View>
      </View>

      <Panel>
        <Text style={styles.label}>Your hand ({code})</Text>
        <CardRow cards={spot.cards} />
        <Text style={styles.label}>Seat</Text>
        <Body>{POSITION_LABEL[spot.position]}</Body>
        <Text style={styles.label}>Action before you</Text>
        <Body>{SITUATION_LABEL[spot.situation]}</Body>
      </Panel>

      <ChoiceRow>
        {ACTIONS.map(({ action, label }) => (
          <Choice
            key={action}
            label={label}
            onPress={() => choose(action)}
            disabled={!!answer}
            state={
              !answer ? 'idle' : action === correct ? 'right' : action === answer ? 'wrong' : 'dim'
            }
          />
        ))}
      </ChoiceRow>

      {answer && (
        <>
          <Panel>
            <H2>{answer === correct ? 'Right.' : `Better: ${labelFor(correct)}.`}</H2>
            <Pill label={`${handTier} hand`} color={TIER_COLOR[handTier]} />
            <Body>{explain(code, spot.position, spot.situation)}</Body>
          </Panel>
          <PrimaryButton label="Next hand" onPress={() => next()} />
          <RangeChart position={spot.position} situation={spot.situation} highlight={code} />
        </>
      )}
    </Screen>
  );
}

function labelFor(action: Action): string {
  return ACTIONS.find((a) => a.action === action)!.label.toLowerCase();
}

const ACTION_COLOR: Record<Action, string> = {
  raise: colors.raise,
  call: colors.call,
  fold: colors.fold,
};

/** The full 13×13 chart for this seat and situation, so one answer teaches the whole range. */
function RangeChart({
  position,
  situation,
  highlight,
}: {
  position: Position;
  situation: Situation;
  highlight: string;
}) {
  return (
    <Panel>
      <H2>The whole chart for this spot</H2>
      <Body muted>
        Pairs run down the diagonal, suited hands sit above it and offsuit hands below.
      </Body>
      <View style={styles.legend}>
        {ACTIONS.map(({ action, label }) => (
          <Pill key={action} label={label} color={ACTION_COLOR[action]} />
        ))}
      </View>
      <View style={styles.grid}>
        {allHandCodes().map((row, i) => (
          <View key={i} style={styles.gridRow}>
            {row.map((code) => (
              <View
                key={code}
                style={[
                  styles.cell,
                  { backgroundColor: ACTION_COLOR[recommend(code, position, situation)] },
                  code === highlight && styles.cellHighlight,
                ]}
              >
                <Text style={styles.cellText} numberOfLines={1} adjustsFontSizeToFit>
                  {code}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  score: { color: colors.chalk, fontSize: 16, fontWeight: '700' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toggleText: { color: colors.muted, fontSize: 14 },
  label: { color: colors.muted, fontSize: 13, textTransform: 'uppercase', letterSpacing: 1 },
  legend: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  grid: { gap: 1 },
  gridRow: { flexDirection: 'row', gap: 1 },
  cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 2 },
  cellHighlight: { borderWidth: 2, borderColor: '#fff' },
  cellText: { color: colors.chalk, fontSize: 9, fontWeight: '700' },
});
