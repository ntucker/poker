import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useBrand } from '../theme/useBrand';

/** A felt panel with an inset line, for a result laid on the table. */
export function Felt({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const brand = useBrand();
  return (
    <View style={[styles.panel, { backgroundColor: brand('felt') }, style]}>
      <View pointerEvents="none" style={[styles.inset, { borderColor: brand('line') }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 22, padding: 18, gap: 8 },
  inset: { position: 'absolute', inset: 6, borderRadius: 16, borderWidth: 1 },
});
