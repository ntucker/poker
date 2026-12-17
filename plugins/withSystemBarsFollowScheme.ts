import {
  AndroidConfig,
  CodeGenerator,
  type ConfigPlugin,
  withMainActivity,
} from 'expo/config-plugins';

const IMPORTS = [
  'android.content.res.Configuration',
  'androidx.core.view.WindowInsetsControllerCompat',
];

/** Kotlin added to MainActivity, each after the first line its anchor matches. */
const ADDITIONS = [
  {
    tag: 'launch',
    anchor: /^\s*super\.onCreate\(/,
    code: '    matchSystemBarsToScheme()',
  },
  {
    tag: 'methods',
    anchor: /^class MainActivity\b/,
    code: `  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    matchSystemBarsToScheme()
  }

  private fun matchSystemBarsToScheme() {
    // Light unless the device says night, as React Native's Appearance (and so useScheme) decides.
    val night = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
    val light = night != Configuration.UI_MODE_NIGHT_YES
    WindowInsetsControllerCompat(window, window.decorView).run {
      isAppearanceLightStatusBars = light
      isAppearanceLightNavigationBars = light
    }
  }
`,
  },
];

/**
 * Android: the status and navigation bar icons follow the device's light or dark
 * mode, as the app's colors do (`src/theme/useScheme.ts`), Modals included.
 *
 * React Native's `StatusBar` can't: on Android 12+ it sets only the window's
 * newer appearance flag, but a Modal copies the older flag onto its own window,
 * so a Modal (a tooltip, a dialog) opened in light mode turned the icons white.
 * androidx's `WindowInsetsControllerCompat` sets both. The activity applies it at
 * launch and on each mode change, which doesn't recreate it (`uiMode` is in its
 * `configChanges`).
 */
export const withSystemBarsFollowScheme: ConfigPlugin = (config) =>
  withMainActivity(config, (activity) => {
    if (activity.modResults.language !== 'kt') {
      throw new Error('withSystemBarsFollowScheme expects a Kotlin MainActivity.');
    }
    activity.modResults.contents = addSystemBarsCode(activity.modResults.contents);
    return activity;
  });

/** MainActivity's Kotlin with the code above added; running it again changes nothing. */
export function addSystemBarsCode(mainActivity: string): string {
  const withImports = AndroidConfig.CodeMod.addImports(mainActivity, IMPORTS, false);
  return ADDITIONS.reduce(
    (src, { tag, anchor, code }) =>
      CodeGenerator.mergeContents({
        src,
        newSrc: code,
        anchor,
        offset: 1,
        tag: `system-bars-follow-scheme-${tag}`,
        comment: '//',
      }).contents,
    withImports,
  );
}
