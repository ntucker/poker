import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors } from '../ui/kit';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.rail },
          headerTintColor: colors.chalk,
          headerTitleStyle: { fontWeight: '800' },
          contentStyle: { backgroundColor: colors.felt },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Outsmart' }} />
        <Stack.Screen name="preflop" options={{ title: 'Pre-flop trainer' }} />
        <Stack.Screen name="draws" options={{ title: 'Draw odds trainer' }} />
        <Stack.Screen name="cheatsheet" options={{ title: 'Cheat sheet' }} />
      </Stack>
    </>
  );
}
