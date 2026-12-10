import { DataProvider } from '@data-client/react';
// One import per face: the package's index would put all 18 faces in the web export.
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { SilkProvider } from '@reactive/silk-native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { type InterFace, interDefinitions } from '../theme/fonts';
import { themes } from '../theme/theme';
import { useScheme } from '../theme/useScheme';

// Asset ids; `satisfies` fails the build when INTER_FACES gains a face this lacks.
const INTER_FILES = {
  '400Regular': Inter_400Regular,
  '500Medium': Inter_500Medium,
  '600SemiBold': Inter_600SemiBold,
  '700Bold': Inter_700Bold,
  '800ExtraBold': Inter_800ExtraBold,
} satisfies Record<InterFace, number>;

const WEB_FONTS = [
  { fontFamily: 'Inter', fontDefinitions: interDefinitions((face) => INTER_FILES[face]) },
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
