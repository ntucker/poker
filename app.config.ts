// Lets this config import the app's TypeScript (the brand palette).
import 'tsx/cjs';

import type { ConfigContext, ExpoConfig } from 'expo/config';

import { brandColor } from './src/brand/palette';
import { interDefinitions } from './src/theme/fonts';
import { withSystemBarsFollowScheme } from './plugins/withSystemBarsFollowScheme';

/**
 * The site's path on its host: `/poker` on GitHub Pages, and
 * `/poker/pr-preview/pr-<N>` for a pull request's preview. CI sets it.
 */
const baseUrl = process.env.EXPO_BASE_URL ?? '';

export default ({ config }: ConfigContext): ExpoConfig =>
  withSystemBarsFollowScheme(appConfig(config));

const appConfig = (config: ConfigContext['config']): ExpoConfig => ({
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
    // The live camera that reads cards.
    permissions: ['android.permission.CAMERA'],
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
    // react-native-fast-tflite, which reads the camera cards, needs Android 8.0 (API 26) or later.
    ['expo-build-properties', { android: { minSdkVersion: 26 } }],
    // Android links Inter into the app so it is there at launch. Loaded later,
    // text keeps the width it measured in the fallback font, and clips.
    [
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: 'Inter',
              fontDefinitions: interDefinitions(
                (face) => `./node_modules/@expo-google-fonts/inter/${face}/Inter_${face}.ttf`,
              ),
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
