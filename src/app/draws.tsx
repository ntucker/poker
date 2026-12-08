import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type Rng, shuffle } from '../poker/cards';
import {
  type DrawSpot,
  callEV,
  dealDrawSpot,
  denyingBetFraction,
  describeDraw,
  hitByRiver,
  hitNextCard,
  potOddsNeeded,
  ruleOf2And4,
} from '../poker/odds';
import {
  Body,
  CardRow,
  Choice,
  ChoiceRow,
  type ChoiceState,
  H2,
  Panel,
  PrimaryButton,
  Screen,
  colors,
  pct,
} from '../ui/kit';

interface Round extends DrawSpot {
  street: 'flop' | 'turn';
  unseen: number;
  /** The pot before the opponent's bet. */
  pot: number;
  bet: number;
  outsChoices: number[];
  oddsChoices: number[];
}

const BET_SIZES = [1 / 3, 1 / 2, 2 / 3, 1];
const DENY_CHOICES = [
  { label: '¼ pot', value: 1 / 4 },
  { label: '⅓ pot', value: 1 / 3 },
  { label: '½ pot', value: 1 / 2 },
  { label: '¾ pot', value: 3 / 4 },
  { label: 'Pot', value: 1 },
];

function dealRound(rng: Rng = Math.random): Round {
  const street = rng() < 0.6 ? 'flop' : 'turn';
  const spot = dealDrawSpot(rng, street);
  const outs = spot.outs.cards.length;
  const unseen = street === 'flop' ? 47 : 46;
  const pot = [20, 30, 40, 60, 100][Math.floor(rng() * 5)];
  const bet = Math.round(pot * BET_SIZES[Math.floor(rng() * BET_SIZES.length)]);
  const outsPool = shuffle([4, 6, 8, 9, 12, 15].filter((n) => n !== outs), rng).slice(0, 3);
  const right = Math.round(hitNextCard(outs, unseen) * 100);
  const oddsPool = [...new Set([right, outs * 4, Math.round(right / 2), right + 10])].filter(
    (n) => n !== right,
  );
  return {
    ...spot,
    street,
    unseen,
    pot,
    bet,
    outsChoices: [outs, ...outsPool].sort((a, b) => a - b),
    oddsChoices: [right, ...oddsPool.slice(0, 3)].sort((a, b) => a - b),
  };
}

type Step = 'outs' | 'odds' | 'call' | 'deny' | 'done';
const ORDER: Step[] = ['outs', 'odds', 'call', 'deny', 'done'];

export default function Draws() {
  const [round, setRound] = useState(() => dealRound());
  const [answers, setAnswers] = useState<Partial<Record<Step, number>>>({});
  const [score, setScore] = useState({ right: 0, total: 0 });

  const outs = round.outs.cards.length;
  const equity = hitNextCard(outs, round.unseen);
  const finalPot = round.pot + round.bet; // what you win if you call and hit
  const needed = potOddsNeeded(finalPot, round.bet);
  const ev = callEV(equity, finalPot, round.bet);
  const shouldCall = ev > 0 ? 1 : 0;
  const denyFraction = denyingBetFraction(equity);
  const denyRight = DENY_CHOICES.find((c) => c.value >= denyFraction - 0.005)?.value ?? 1;

  const rightAnswer: Record<Exclude<Step, 'done'>, number> = {
    outs,
    odds: Math.round(equity * 100),
    call: shouldCall,
    deny: denyRight,
  };
  const step = ORDER.find((s) => s !== 'done' && answers[s] === undefined) ?? 'done';

  function answer(s: Exclude<Step, 'done'>, value: number) {
    if (answers[s] !== undefined) return;
    setAnswers((a) => ({ ...a, [s]: value }));
    setScore((sc) => ({
      right: sc.right + (value === rightAnswer[s] ? 1 : 0),
      total: sc.total + 1,
    }));
  }

  function stateFor(s: Exclude<Step, 'done'>, value: number): ChoiceState {
    const given = answers[s];
    if (given === undefined) return 'idle';
    if (value === rightAnswer[s]) return 'right';
    return value === given ? 'wrong' : 'dim';
  }

  const reached = (s: Step) => ORDER.indexOf(step) >= ORDER.indexOf(s);

  return (
    <Screen>
      <Text style={styles.score}>
        Score {score.right}/{score.total}
      </Text>
      <Panel>
        <Text style={styles.label}>Your hand</Text>
        <CardRow cards={round.hole} />
        <Text style={styles.label}>Board ({round.street === 'flop' ? 'the flop' : 'the turn'})</Text>
        <CardRow cards={round.board} />
      </Panel>

      <Panel>
        <H2>1. How many outs do you have for a flush or straight?</H2>
        <ChoiceRow>
          {round.outsChoices.map((n) => (
            <Choice key={n} label={String(n)} onPress={() => answer('outs', n)} state={stateFor('outs', n)} />
          ))}
        </ChoiceRow>
        {answers.outs !== undefined && (
          <>
            <Body>
              You have {describeDraw(round.outs)}: {outs} outs. Common counts: flush draw 9,
              open-ended straight draw 8, gutshot 4, flush draw plus straight draw 15 (the cards that
              would do both are counted once).
            </Body>
            <CardRow cards={round.outs.cards} size="sm" />
          </>
        )}
      </Panel>

      {reached('odds') && (
        <Panel>
          <H2>2. What is your chance to hit on the very next card?</H2>
          <ChoiceRow>
            {round.oddsChoices.map((n) => (
              <Choice key={n} label={`${n}%`} onPress={() => answer('odds', n)} state={stateFor('odds', n)} />
            ))}
          </ChoiceRow>
          {answers.odds !== undefined && (
            <Body>
              {outs} outs out of {round.unseen} unseen cards = {pct(equity, 1)}. Shortcut: outs × 2 ={' '}
              {pct(ruleOf2And4(outs, 1))}.
              {round.street === 'flop' &&
                ` By the river (seeing both cards) it is ${pct(hitByRiver(outs), 1)}, roughly outs × 4 = ${pct(
                  ruleOf2And4(outs, 2),
                )}. Use the two-card number only when you are all-in, because otherwise you will face another bet on the turn.`}
            </Body>
          )}
        </Panel>
      )}

      {reached('call') && (
        <Panel>
          <H2>
            3. The pot is ${round.pot}. Your opponent bets ${round.bet}. Call or fold?
          </H2>
          <ChoiceRow>
            <Choice label="Fold" onPress={() => answer('call', 0)} state={stateFor('call', 0)} />
            <Choice label={`Call $${round.bet}`} onPress={() => answer('call', 1)} state={stateFor('call', 1)} />
          </ChoiceRow>
          {answers.call !== undefined && (
            <Body>
              Calling ${round.bet} to win ${finalPot} means you need to win {pct(needed, 1)} of the time
              (call ÷ (pot + bet + call)). You hit {pct(equity, 1)}, so the call is worth{' '}
              {ev >= 0 ? '+' : '−'}${Math.abs(ev).toFixed(2)} on average:{' '}
              {pct(equity, 1)} × ${finalPot} − {pct(1 - equity, 1)} × ${round.bet}.{' '}
              {shouldCall
                ? 'Call.'
                : 'Fold, unless you expect to win a lot more on later streets when you hit (called "implied odds").'}
            </Body>
          )}
        </Panel>
      )}

      {reached('deny') && (
        <Panel>
          <H2>
            4. Flip it: you have a made hand and think your opponent holds this draw. What is the
            smallest bet that makes their call a mistake?
          </H2>
          <ChoiceRow>
            {DENY_CHOICES.map((c) => (
              <Choice key={c.label} label={c.label} onPress={() => answer('deny', c.value)} state={stateFor('deny', c.value)} />
            ))}
          </ChoiceRow>
          {answers.deny !== undefined && (
            <Body>
              A bet of B into a pot of P offers them B ÷ (P + 2B). With {pct(equity, 1)} to hit, any bet
              above {pct(denyFraction)} of the pot charges them too much.{' '}
              {denyFraction > 1
                ? 'With this many outs they are close to a favorite, so even a pot-sized bet cannot price them out.'
                : 'Smaller bets give them a profitable call.'}
            </Body>
          )}
        </Panel>
      )}

      {step === 'done' && (
        <View>
          <PrimaryButton
            label="Next spot"
            onPress={() => {
              setRound(dealRound());
              setAnswers({});
            }}
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  score: { color: colors.chalk, fontSize: 16, fontWeight: '700' },
  label: { color: colors.muted, fontSize: 13, textTransform: 'uppercase', letterSpacing: 1 },
});
