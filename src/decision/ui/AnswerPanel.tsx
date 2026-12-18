import { Pressable, Text, Tooltip } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { Felt } from '../../ui/Felt';
import { InfoIcon } from '../../ui/icons';
import { flipOf, rowOf, type AnyFactorResult, type Decision, type Wording } from '../decision';
import { ActionChip } from './ActionChip';

export interface AnswerPanelProps<Input, Values extends object, FactId extends string> {
  readonly decision: Decision<Input, Values, FactId>;
  readonly wording: Wording<Input, Values, FactId>;
  /** Drawn under the answer: the feature's own lines. */
  readonly children?: ReactNode;
  /**
   * Called with a flip's input when the player taps its line, to set that value. Without it,
   * lines are text only.
   */
  readonly onFlip?: (input: Input) => void;
  /**
   * Whether a tap can set this factor; a factor the screen reads from elsewhere, such as the
   * table, can't be. Every factor can when left out.
   */
  readonly canFlip?: (result: AnyFactorResult<Input, Values>) => boolean;
}

/**
 * An answer laid on felt: the action chip, the line that would change it, a row for each other
 * input that could, inputs that can't shown disabled, and the numbers behind it one tap away.
 */
export function AnswerPanel<Input, Values extends object, FactId extends string>({
  decision,
  wording,
  children,
  onFlip,
  canFlip = () => true,
}: AnswerPanelProps<Input, Values, FactId>) {
  const flipHandler = (result: AnyFactorResult<Input, Values>) =>
    canFlip(result) ? onFlip : undefined;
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
          {lead && <FlipLines result={lead} wording={wording} onFlip={flipHandler(lead)} />}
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
              {rowOf(wording, result)}
            </Text>
            {inert && (
              <Text role="caption" style={{ color: brand('muted') }}>
                Same answer either way
              </Text>
            )}
            <FlipLines result={result} wording={wording} onFlip={flipHandler(result)} />
          </View>
        );
      })}
      {children}
    </Felt>
  );
}

/** One line per value that would change the answer; a tap sets that value when it can. */
function FlipLines<Input, Values extends object, FactId extends string>({
  result,
  wording,
  onFlip,
}: {
  result: AnyFactorResult<Input, Values>;
  wording: Wording<Input, Values, FactId>;
  onFlip: ((input: Input) => void) | undefined;
}) {
  const brand = useBrand();
  return result.flips.map((flip) => {
    const line = (
      <Text
        role="body"
        style={
          onFlip ? [styles.tapText, { color: brand('accent') }] : { color: brand('textSecondary') }
        }
      >
        {flipOf(wording, result, flip)}
      </Text>
    );
    return onFlip ? (
      <Pressable
        key={String(flip.value)}
        role="button"
        onPress={() => onFlip(flip.input)}
        style={styles.tap}
      >
        {line}
      </Pressable>
    ) : (
      <View key={String(flip.value)}>{line}</View>
    );
  });
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, gap: 4, minWidth: 0 },
  verdict: { fontSize: 30, lineHeight: 36, fontWeight: '800' },
  info: { alignSelf: 'flex-start', padding: 4 },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 2 },
  disabled: { opacity: 0.6 },
  tap: { minHeight: 44, justifyContent: 'center' },
  tapText: { fontWeight: '600' },
});
