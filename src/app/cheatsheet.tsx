import { StyleSheet, Text, View } from 'react-native';

import { hitByRiver, hitNextCard, potOddsNeeded } from '../poker/odds';
import { Body, H2, Panel, Screen, colors, pct } from '../ui/kit';

const OUTS = [
  { outs: 4, example: 'Gutshot straight draw' },
  { outs: 6, example: 'Two overcards' },
  { outs: 8, example: 'Open-ended straight draw' },
  { outs: 9, example: 'Flush draw' },
  { outs: 12, example: 'Flush draw + gutshot' },
  { outs: 15, example: 'Flush draw + open-ended' },
];

const BETS = [
  { label: '¼ pot', fraction: 0.25 },
  { label: '⅓ pot', fraction: 1 / 3 },
  { label: '½ pot', fraction: 0.5 },
  { label: '¾ pot', fraction: 0.75 },
  { label: 'Pot', fraction: 1 },
];

function Row({ cells, header }: { cells: string[]; header?: boolean }) {
  return (
    <View style={[styles.row, header && styles.headerRow]}>
      {cells.map((c, i) => (
        <Text key={i} style={[styles.cell, i === 0 && styles.first, header && styles.headerCell]}>
          {c}
        </Text>
      ))}
    </View>
  );
}

export default function CheatSheet() {
  return (
    <Screen>
      <Panel>
        <H2>Chance to complete your draw</H2>
        <Row header cells={['Draw', 'Outs', 'Next card', 'Flop → river']} />
        {OUTS.map(({ outs, example }) => (
          <Row
            key={outs}
            cells={[example, String(outs), pct(hitNextCard(outs, 47)), pct(hitByRiver(outs))]}
          />
        ))}
        <Body muted>
          Shortcut: outs × 2 for one card, outs × 4 for two cards (subtract outs − 8 when you have more
          than 8 outs).
        </Body>
      </Panel>

      <Panel>
        <H2>Equity you need to call a bet</H2>
        <Row header cells={['Opponent bets', 'You need']} />
        {BETS.map(({ label, fraction }) => (
          <Row key={label} cells={[label, pct(potOddsNeeded(1 + fraction, fraction))]} />
        ))}
        <Body muted>
          Compare with the table above. A flush draw (19% on the next card) can call a ¼-pot bet, but not
          a ½-pot bet without implied odds.
        </Body>
      </Panel>

      <Panel>
        <H2>Pre-flop in one breath</H2>
        <Body>
          Folded to you: raise or fold, never limp. Medium hands (QJ, small pairs, suited connectors)
          are raises from the cutoff and button, and folds from early seats. Facing a raise: re-raise
          TT+ and AK/AQs, call with small pairs and suited connectors when it is cheap, fold offsuit
          hands like QJ and KJ.
        </Body>
      </Panel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderColor: '#1d6b45' },
  headerRow: { borderColor: colors.gold },
  cell: { flex: 1, color: colors.chalk, fontSize: 15, textAlign: 'right' },
  first: { flex: 2, textAlign: 'left' },
  headerCell: { color: colors.gold, fontWeight: '700', fontSize: 13 },
});
