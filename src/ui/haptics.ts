import { AndroidHaptics, performAndroidHapticsAsync } from 'expo-haptics';

/** The moments the app answers with a touch, each with the Android haptic that fits it. */
const FEELS = {
  /** A sheet rises from the bottom. */
  sheetOpened: AndroidHaptics.Context_Click,
} satisfies Record<string, AndroidHaptics>;

/**
 * Answers `moment` with its haptic, following the phone's touch-feedback setting. Android only:
 * expo-haptics' web shim buzzes the motor rather than ticking.
 */
export function haptic(moment: keyof typeof FEELS) {
  if (process.env.EXPO_OS !== 'android') return;
  // A phone without haptics stays still.
  performAndroidHapticsAsync(FEELS[moment]).catch(() => {});
}
