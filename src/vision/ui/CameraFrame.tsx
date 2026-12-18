import { Text } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { cameraStateText, type CameraState } from './cameraState';

/**
 * The camera's view, cropped to the square the model reads, with what the camera is doing
 * under it.
 */
export function CameraFrame({ state, children }: { state: CameraState; children: ReactNode }) {
  const brand = useBrand();
  return (
    <View style={styles.frame}>
      <View style={[styles.view, { backgroundColor: brand('shadow') }]}>{children}</View>
      <Text role="caption" style={{ color: brand('muted') }}>
        {cameraStateText(state)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { gap: 6, alignItems: 'center' },
  view: { width: '100%', maxWidth: 320, aspectRatio: 1, borderRadius: 16, overflow: 'hidden' },
});
