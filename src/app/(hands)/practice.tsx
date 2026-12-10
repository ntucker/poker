import { useController, useDLE } from '@data-client/react';
import { Button, Pressable, Progress, Text } from '@reactive/silk-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { handOfCards } from '../../hands/cards';
import { categorize, exampleOf } from '../../hands/categorize';
import { answer, isOver, kindOnTable, newRound, ROUND_LENGTH, type Round } from '../../hands/round';
import { HAND_KINDS, TIERS, type Tier } from '../../hands/tiers';
import { FannedCards } from '../../hands/ui/FannedCards';
import { TIER_LABEL, TierChip } from '../../hands/ui/TierChip';
import { VerdictPanel } from '../../hands/ui/VerdictPanel';
import { bandOf, DEFAULT_PLAYERS, type PlayerCount } from '../../players/players';
import { getPracticeStats, recordAnswer } from '../../resources/PracticeStats';
import { getSettings } from '../../resources/Settings';
import { useBrand } from '../../theme/useBrand';
import { useHydrated } from '../../theme/useHydrated';
import { Felt } from '../../ui/Felt';

/**
 * Practice: the app deals a hand, the player taps Play, Mid or Junk, and the
 * next hand comes at once with the last one explained below it.
 */
export default function Practice() {
  // The deal is random, so the pre-rendered page shows an empty table.
  return useHydrated() ? <Dealt /> : <Table round={undefined} onPick={undefined} />;
}

/** A round in play, dealt on the device. */
function Dealt() {
  const ctrl = useController();
  const { data } = useDLE(getSettings);
  const players = data?.players ?? DEFAULT_PLAYERS;
  const [round, setRound] = useState(() => newRound());
  // The hand last answered: a second tap before the next render (two chips at
  // once) still sees this round, and must not grade or save it again.
  const answered = useRef<Round>(undefined);

  if (isOver(round)) {
    return <RoundOver round={round} players={players} onAgain={() => setRound(newRound())} />;
  }

  const pick = (guess: Tier) => {
    if (answered.current === round) return;
    answered.current = round;
    const correct = categorize(handOfCards(...round.cards), players).tier;
    const next = answer(round, guess, correct, players);
    setRound(next);
    void ctrl.fetch(recordAnswer, {
      kind: kindOnTable(round),
      correct: guess === correct,
      streak: next.streak,
    });
  };

  // Graded at the saved table size, so answers wait until it is read.
  return <Table round={round} onPick={data ? pick : undefined} />;
}

interface TableProps {
  /** The round, or nothing before the deal. */
  readonly round: Round | undefined;
  /** Takes an answer; leave out while answers can't be taken. */
  readonly onPick: ((guess: Tier) => void) | undefined;
}

function Table({ round, onPick }: TableProps) {
  const brand = useBrand();
  return (
    <>
      <View style={styles.status}>
        <Text role="bodySm" style={{ color: brand('muted') }}>
          Hand {(round?.played ?? 0) + 1} of {ROUND_LENGTH}
        </Text>
        <Text role="bodySm" style={{ color: brand('muted') }}>
          {round?.streak ? `${round.streak} right in a row` : ' '}
        </Text>
      </View>
      <Progress value={round?.played ?? 0} max={ROUND_LENGTH} aria-label="Round progress" />
      <FannedCards cards={round?.cards ?? [undefined, undefined]} />
      <Text role="headingSm" style={[styles.ask, { color: brand('text') }]}>
        Play, Mid or Junk?
      </Text>
      <View style={styles.answers}>
        {TIERS.map((tier) => (
          <Pressable
            key={tier}
            role="button"
            aria-label={TIER_LABEL[tier]}
            disabled={!onPick}
            onPress={() => onPick?.(tier)}
            style={styles.answer}
          >
            <TierChip tier={tier} size={92} />
          </Pressable>
        ))}
      </View>
      {round?.last && <LastHand last={round.last} />}
    </>
  );
}

function LastHand({ last }: { last: NonNullable<Round['last']> }) {
  const { players } = last;
  const verdict = categorize(handOfCards(...last.cards), players);
  const right = last.guess === last.answer;
  return (
    <VerdictPanel
      verdict={verdict}
      players={players}
      chip={44}
      title={right ? 'Correct' : `Not quite: ${TIER_LABEL[last.answer]}`}
      lead={<FannedCards cards={last.cards} width={36} />}
    />
  );
}

interface RoundOverProps {
  readonly round: Round;
  readonly players: PlayerCount;
  readonly onAgain: () => void;
}

function RoundOver({ round, players, onAgain }: RoundOverProps) {
  const brand = useBrand();
  const { data: stats } = useDLE(getPracticeStats);
  const missed = stats?.mostMissed.slice(0, 3) ?? [];
  return (
    <>
      {round.last && <LastHand last={round.last} />}
      <Felt>
        <Text role="heading" style={{ color: brand('text') }}>
          {round.right} of {ROUND_LENGTH} right
        </Text>
        <Text role="bodySm" style={{ color: brand('muted') }}>
          Best streak ever: {stats?.bestStreak ?? 0}
        </Text>
        {missed.length > 0 && (
          <View style={styles.missed}>
            <Text role="caption" style={[styles.section, { color: brand('muted') }]}>
              Missed most
            </Text>
            {missed.map(({ id, record }) => {
              const kind = HAND_KINDS.find((k) => k.id === id);
              if (!kind) return null;
              const example = exampleOf(id);
              return (
                <View key={id} style={styles.missedRow}>
                  <TierChip tier={kind.tier[bandOf(players)]} size={22} />
                  <Text role="body" style={[styles.missedName, { color: brand('text') }]}>
                    {kind.label}
                    {example && (
                      <Text role="body" style={{ color: brand('muted') }}>
                        {' '}
                        ({example})
                      </Text>
                    )}
                  </Text>
                  <Text role="bodySm" style={{ color: brand('muted') }}>
                    {record.missed} of {record.seen}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
        <Button onPress={onAgain} style={styles.again}>
          New round
        </Button>
      </Felt>
    </>
  );
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', justifyContent: 'space-between' },
  ask: { textAlign: 'center' },
  answers: { flexDirection: 'row', justifyContent: 'space-around' },
  answer: { borderRadius: 9999 },
  missed: { gap: 8 },
  section: { fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase' },
  missedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  missedName: { flex: 1 },
  again: { alignSelf: 'flex-start' },
});
