import { Dialog, Pressable } from '@reactive/silk-native';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBrand } from '../theme/useBrand';
import { haptic } from './haptics';
import { CloseIcon } from './icons';

export interface SheetProps {
  /** Whether it shows: it slides up as this turns on and down as it turns off. */
  readonly open: boolean;
  /** The sheet's name, at its top and for screen readers. */
  readonly title: string;
  /** The close button, a tap beside the sheet, Escape, Android's back button, or a drag down. */
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/**
 * A sheet that rises from the bottom over a veiled page. Silk's bottom Dialog: it follows a drag
 * on the UI thread and closes when thrown down. Its content scrolls once taller than the screen,
 * and a pull-down at the content's top moves the sheet. It ticks on Android as it opens.
 */
export function Sheet({ open, title, onClose, children }: SheetProps) {
  const brand = useBrand();
  const bottom = useBottomInset();
  useEffect(() => {
    if (open) haptic('sheetOpened');
  }, [open]);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Content placement="bottom" style={[styles.sheet, { paddingBottom: bottom }]}>
        <View style={styles.head}>
          <Dialog.Title>{title}</Dialog.Title>
          <Pressable
            role="button"
            aria-label="Close"
            hitSlop={8}
            onPress={onClose}
            style={styles.close}
          >
            <CloseIcon color={brand('muted')} />
          </Pressable>
        </View>
        <Dialog.ScrollView contentContainerStyle={styles.content}>{children}</Dialog.ScrollView>
      </Dialog.Content>
    </Dialog.Root>
  );
}

/**
 * Android's navigation bar: the app runs edge to edge, so the sheet reaches under the bar and
 * pads its content above it. The web's sheet ends above the browser's bars.
 */
const useBottomInset = process.env.EXPO_OS === 'web' ? () => 0 : () => useSafeAreaInsets().bottom;

/** Space inside the sheet. */
const INSET = 20;

const styles = StyleSheet.create({
  // The head and the scrolling content keep their own insets, so the content scrolls edge to edge.
  sheet: { maxWidth: 560, padding: 0 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: INSET - 8,
    paddingLeft: INSET,
    paddingRight: INSET - 8,
  },
  close: { padding: 8 },
  content: { padding: INSET, paddingTop: 8, gap: 16 },
});
