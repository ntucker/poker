import { DataProvider } from '@data-client/react';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { SilkProvider } from '@reactive/silk-native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { themes } from '../theme/theme';
import { useScheme } from '../theme/useScheme';

const WEB_FONTS = [
  {
    fontFamily: 'Inter',
    fontDefinitions: [
      { path: Inter_400Regular, weight: 400 },
      { path: Inter_500Medium, weight: 500 },
      { path: Inter_600SemiBold, weight: 600 },
      { path: Inter_700Bold, weight: 700 },
      { path: Inter_800ExtraBold, weight: 800 },
    ],
  },
];

export default function RootLayout() {
  const scheme = useScheme();
  const theme = themes[scheme];
  // On the web, text draws in the system font until Inter arrives, so nothing
  // waits on it. Android has Inter built in (app.config.ts), so it loads nothing.
  useFonts(Platform.OS === 'web' ? WEB_FONTS : []);

  return (
    <DataProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SilkProvider theme={theme}>
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.semantic.color.surface },
            }}
          />
        </SilkProvider>
      </GestureHandlerRootView>
    </DataProvider>
  );
}
