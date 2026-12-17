import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { haptic } from './haptics';
import { Sheet } from './Sheet';

jest.mock('./haptics', () => ({ haptic: jest.fn() }));
// Silk's Dialog needs the gesture and animation runtimes, which Jest lacks: its parts pass through.
jest.mock('@reactive/silk-native', () => {
  const { Pressable, Text, View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  const Pass = ({ children }: { children?: ReactNode }) => children;
  return {
    Pressable,
    Dialog: { Root: Pass, Content: View, Title: Text, ScrollView: View },
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 24 },
};

describe('the sheet', () => {
  it('ticks once as it opens, and its close button closes it', async () => {
    const onClose = jest.fn();
    const sheet = (open: boolean) => (
      <SafeAreaProvider initialMetrics={METRICS}>
        <Sheet open={open} title="Seat 3" onClose={onClose}>
          <Text>Inside</Text>
        </Sheet>
      </SafeAreaProvider>
    );
    const { rerender } = await render(sheet(false));
    expect(haptic).not.toHaveBeenCalled();
    await rerender(sheet(true));
    await rerender(sheet(true));
    expect(haptic).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Inside')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
