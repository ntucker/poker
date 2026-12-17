import { Text } from '@reactive/silk-native';
import { StyleSheet } from 'react-native';

import { useBrand } from '../theme/useBrand';

/** A small capitalised heading over a part of a screen, such as "Pick two cards". */
export function SectionLabel({ children }: { children: string }) {
  const brand = useBrand();
  return (
    <Text role="caption" style={[styles.label, { color: brand('muted') }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase' },
});
