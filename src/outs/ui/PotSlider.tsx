import { Slider, Text, useSliderMarkStyle } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { POT_STEP } from '../price';
import { multipleText } from './handWording';

/** The slider's left end, before any pot: a pot holds at least the call. */
const UNSET = 1 - POT_STEP;

/** A line on the pot slider at the exact break-even. */
function CallMark({ at }: { at: number }) {
  const brand = useBrand();
  const markStyle = useSliderMarkStyle();
  return (
    <View
      pointerEvents="none"
      style={[styles.mark, { backgroundColor: brand('accent') }, markStyle(at, -1.5)]}
    />
  );
}

export interface PotSliderProps {
  readonly multiple: number | undefined;
  readonly steps: readonly number[];
  /** The exact break-even, marked on the slider; none when no pot pays a call. */
  readonly needed?: number;
}

/**
 * The pot as a multiple of the call, kept in the search param `pot`, with a mark at the exact
 * break-even. Its left end is "not set": the thumb starts there, so any pot is a change.
 */
export function PotSlider({ multiple, steps, needed }: PotSliderProps) {
  const brand = useBrand();
  const router = useRouter();
  // The thumb's value while it slides; the param changes once, when the slide ends.
  const [sliding, setSliding] = useState<number>();
  const value = sliding ?? multiple ?? UNSET;
  const set = value >= 1;
  return (
    <View style={styles.pot}>
      <Text role="label" style={{ color: brand('text') }}>
        {set ? `Pot ${multipleText(value)}× your call` : 'Slide to the pot, counted in your calls'}
      </Text>
      <Slider
        min={UNSET}
        max={steps.at(-1)!}
        step={POT_STEP}
        value={[value]}
        thumbLabels={['Pot, in calls']}
        thumbValueText={[set ? `${multipleText(value)} times your call` : 'not set']}
        onValueChange={([next]) => setSliding(next)}
        onValueCommit={([next]) => {
          setSliding(undefined);
          router.setParams({ pot: next! >= 1 ? String(next) : undefined });
        }}
      >
        {/* Below one call every pot calls, so the mark sits at the slider's first pot. */}
        {needed !== undefined && <CallMark at={Math.max(needed, 1)} />}
      </Slider>
    </View>
  );
}

const styles = StyleSheet.create({
  pot: { gap: 6 },
  mark: { position: 'absolute', top: -6, bottom: -6, width: 3, borderRadius: 2 },
});
