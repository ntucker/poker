/**
 * Runs the config plugins against Expo's current Android template with `expo prebuild`, so a
 * plugin anchor that an Expo SDK bump moved fails before merge, not in the APK build after it.
 *
 * Prebuild needs a fresh `android/`: a stale one keeps the old template, where a moved anchor still
 * matches. An existing `android/` (a local build) is set aside and put back afterwards; with none,
 * the generated one stays for the Gradle steps that follow in CI. Prebuild rewrites package.json's
 * scripts, so this puts that file back too.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const PACKAGE_JSON = join(ROOT, 'package.json');
const ANDROID = join(ROOT, 'android');
const SET_ASIDE = join(ROOT, 'android.check-native');

const packageJson = readFileSync(PACKAGE_JSON);
const hadAndroid = existsSync(ANDROID);
if (hadAndroid) {
  rmSync(SET_ASIDE, { recursive: true, force: true });
  renameSync(ANDROID, SET_ASIDE);
}
// Ctrl-C reaches prebuild too; without a listener Node would exit before restoring the files.
process.on('SIGINT', () => {});
try {
  const { status } = spawnSync(
    'npx',
    ['expo', 'prebuild', '--platform', 'android', '--no-install'],
    {
      cwd: ROOT,
      stdio: 'inherit',
      // Skips Expo's API, so it can't fail the check; the template still comes from npm.
      env: { ...process.env, EXPO_OFFLINE: '1' },
      // npx is a .cmd file on Windows.
      shell: process.platform === 'win32',
    },
  );
  process.exitCode = status ?? 1;
} finally {
  writeFileSync(PACKAGE_JSON, packageJson);
  if (hadAndroid) {
    rmSync(ANDROID, { recursive: true, force: true });
    renameSync(SET_ASIDE, ANDROID);
  }
}
