import { Text } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { cameraStateText, lookTimeText, type CameraState } from './cameraState';

/**
 * The camera's view, cropped to the square the model reads, with what the camera is doing
 * under it. Screen readers hear each change of state, such as a failure, but not the timing of
 * every look.
 */
export function CameraFrame({ state, children }: { state: CameraState; children: ReactNode }) {
  const brand = useBrand();
  const time = lookTimeText(state);
  return (
    <View style={styles.frame}>
      {/* Yoga sizes an aspect ratio before applying maxWidth, so the square sits in a sized box. */}
      <View style={styles.box}>
        <View style={[styles.view, { backgroundColor: brand('shadow') }]}>{children}</View>
      </View>
      <View style={styles.caption}>
        <View aria-live="polite">
          <Text role="caption" style={{ color: brand('muted') }}>
            {cameraStateText(state)}
          </Text>
        </View>
        {time && (
          <Text role="caption" style={{ color: brand('muted') }}>
            · {time}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { gap: 6, alignItems: 'center' },
  caption: { flexDirection: 'row', gap: 4 },
  box: { width: '100%', maxWidth: 320 },
  view: { width: '100%', aspectRatio: 1, borderRadius: 16, overflow: 'hidden' },
});
