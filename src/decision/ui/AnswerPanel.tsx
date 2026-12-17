import { Text, Tooltip } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { Felt } from '../../ui/Felt';
import { InfoIcon } from '../../ui/icons';
import type { Decision, FactorResult, Wording } from '../decision';
import { ActionChip } from './ActionChip';

export interface AnswerPanelProps<Input> {
  readonly decision: Decision<Input>;
  readonly wording: Wording<Input>;
  /** Drawn under the answer: the feature's own lines. */
  readonly children?: ReactNode;
}

/**
 * An answer laid on felt: the action chip, the line that would change it, a row for each other
 * input that could, inputs that can't shown disabled, and the numbers behind it one tap away.
 */
export function AnswerPanel<Input>({ decision, wording, children }: AnswerPanelProps<Input>) {
  const brand = useBrand();
  // Factors come in the order the feature wants them to lead.
  const lead = decision.factors.find((result) => result.flips.length > 0);
  const others = decision.factors.filter((result) => result !== lead);
  return (
    <Felt>
      <View style={styles.top}>
        <ActionChip action={decision.verdict.action} size={84} />
        <View style={styles.words}>
          <Text style={[styles.verdict, { color: brand('text') }]} aria-live="polite">
            {wording.verdict(decision)}
          </Text>
          {lead && <FlipLines result={lead} wording={wording} />}
        </View>
        <Tooltip.Root>
          <Tooltip.Trigger style={styles.info} aria-label="The numbers behind this">
            <InfoIcon color={brand('muted')} size={18} />
          </Tooltip.Trigger>
          <Tooltip.Content side="bottom" align="end">
            {wording.detail(decision)}
          </Tooltip.Content>
        </Tooltip.Root>
      </View>
      {others.map((result) => {
        const inert = result.flips.length === 0;
        return (
          <View
            key={result.factor.id}
            style={[styles.row, { borderTopColor: brand('line') }]}
            aria-disabled={inert}
          >
            <Text
              role="bodySm"
              style={[{ color: brand(inert ? 'muted' : 'text') }, inert && styles.disabled]}
            >
              {wording.factor(result)}
            </Text>
            <FlipLines result={result} wording={wording} />
          </View>
        );
      })}
      {children}
    </Felt>
  );
}

/** One line per value that would change the answer. */
function FlipLines<Input>({
  result,
  wording,
}: {
  result: FactorResult<Input, unknown>;
  wording: Wording<Input>;
}) {
  const brand = useBrand();
  return result.flips.map((flip) => (
    <Text key={String(flip.value)} role="body" style={{ color: brand('textSecondary') }}>
      {wording.flip(result, flip)}
    </Text>
  ));
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, gap: 4, minWidth: 0 },
  verdict: { fontSize: 30, fontWeight: '800' },
  info: { alignSelf: 'flex-start', padding: 4 },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 2 },
  disabled: { opacity: 0.6 },
});
