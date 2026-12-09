import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useBrand } from '../theme/useBrand';

/** The table: the ground colour with soft light falling from the top. */
export function Backdrop({ children }: { children: ReactNode }) {
  const brand = useBrand();
  return (
    <View style={[styles.fill, { backgroundColor: brand('ground') }]}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} aria-hidden>
        <Defs>
          {/* An ellipse 120% of the width across and 55% of the height down, centred on the top edge. */}
          <RadialGradient
            id="light"
            cx={0.5}
            cy={0}
            r={1}
            gradientTransform="translate(0.5 0) scale(1.2 0.55) translate(-0.5 0)"
          >
            <Stop offset="0" stopColor={brand('glow')} />
            <Stop offset="0.7" stopColor={brand('ground')} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#light)" />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
