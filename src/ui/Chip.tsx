import { Text } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useBrand, type BrandName } from '../theme/useBrand';

/** A tier's chip, the raise chip, or the accent chip that marks a choice. */
export type ChipColor = 'play' | 'mid' | 'junk' | 'raise' | 'accent';

/** Each chip's face colour and the ink printed on it. */
export const CHIP_COLORS: Record<ChipColor, readonly [face: BrandName, ink: BrandName]> = {
  play: ['chipPlay', 'inkOnPlay'],
  mid: ['chipMid', 'inkOnMid'],
  junk: ['chipJunk', 'inkOnJunk'],
  raise: ['chipRaise', 'inkOnRaise'],
  accent: ['accent', 'onAccent'],
};

/** Edge spots around the rim, evenly spaced. */
const SPOTS = 8;

export interface ChipProps {
  readonly color: ChipColor;
  /** Diameter in points. */
  readonly size: number;
  /** Printed in the middle, in capitals. */
  readonly label?: ReactNode;
  readonly style?: ViewStyle;
}

/**
 * A poker chip seen from above: a coloured disc with eight cream edge spots
 * and an inner ring, the label printed in the middle.
 */
export function Chip({ color, size, label, style }: ChipProps) {
  const brand = useBrand();
  const [face, ink] = CHIP_COLORS[color];
  const r = size / 2;
  // The rim is the outer tenth of the radius; the spots are dashes along its middle.
  const rim = r * 0.2;
  const rimRadius = r - rim / 2;
  const dash = (2 * Math.PI * rimRadius) / (SPOTS * 2);
  const inner = r * 0.8;
  return (
    <View
      style={[
        styles.chip,
        {
          width: size,
          height: size,
          boxShadow: `0 ${size > 40 ? 4 : 2}px ${size > 40 ? 10 : 5}px ${brand('shadow', 0.4)}`,
        },
        style,
      ]}
    >
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={StyleSheet.absoluteFill}
        aria-hidden
      >
        <Circle cx={r} cy={r} r={r} fill={brand(face)} />
        <Circle
          cx={r}
          cy={r}
          r={rimRadius}
          fill="none"
          stroke={brand('chipEdge')}
          strokeWidth={rim}
          strokeDasharray={`${dash} ${dash}`}
          strokeDashoffset={dash / 2}
        />
        <Circle
          cx={r}
          cy={r}
          r={r - 0.5}
          fill="none"
          stroke={brand('shadow', 0.25)}
          strokeWidth={1}
        />
        <Circle
          cx={r}
          cy={r}
          r={inner - Math.max(1, size * 0.04)}
          fill="none"
          stroke={brand('chipEdge', 0.6)}
          strokeWidth={1}
        />
      </Svg>
      {label !== undefined && (
        <Text
          role="label"
          style={[
            styles.label,
            { color: brand(ink), fontSize: String(label).length > 1 ? size * 0.19 : size * 0.4 },
          ]}
        >
          {label}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { borderRadius: 9999, alignItems: 'center', justifyContent: 'center' },
  label: { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
});
