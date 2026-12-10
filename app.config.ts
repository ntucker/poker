// Lets this config import the app's TypeScript (the brand palette).
import 'tsx/cjs';

import type { ConfigContext, ExpoConfig } from 'expo/config';

import { brandColor } from './src/brand/palette';

/**
 * The site's path on its host: `/poker` on GitHub Pages, and
 * `/poker/pr-preview/pr-<N>` for a pull request's preview. CI sets it.
 */
const baseUrl = process.env.EXPO_BASE_URL ?? '';

const INTER_WEIGHTS = [
  [400, '400Regular'],
  [500, '500Medium'],
  [600, '600SemiBold'],
  [700, '700Bold'],
  [800, '800ExtraBold'],
] as const;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Outs',
  slug: 'outs',
  scheme: 'outs',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  platforms: ['android', 'web'],
  backgroundColor: brandColor('dark', 'ground'),
  android: {
    package: 'com.ntucker.outs',
    adaptiveIcon: {
      backgroundColor: brandColor('dark', 'ground'),
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    bundler: 'metro',
    output: 'static',
    favicon: './assets/favicon.png',
  },
  experiments: {
    baseUrl,
    typedRoutes: true,
    reactCompiler: true,
  },
  plugins: [
    ['expo-router', { asyncRoutes: false }],
    // Android links Inter into the app so it is there at launch. Loaded later,
    // text keeps the width measured in the fallback font and clips (PR 2's
    // device check: "Looku", "Char"). The weights match what the theme uses.
    [
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: 'Inter',
              fontDefinitions: INTER_WEIGHTS.map(([weight, face]) => ({
                weight,
                path: `./node_modules/@expo-google-fonts/inter/${face}/Inter_${face}.ttf`,
              })),
            },
          ],
        },
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 160,
        backgroundColor: brandColor('light', 'ground'),
        dark: { backgroundColor: brandColor('dark', 'ground') },
      },
    ],
  ],
});
