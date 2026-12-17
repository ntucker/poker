/**
 * Runs the config plugins against Expo's current Android template with `expo prebuild`, so a
 * plugin anchor that an Expo SDK bump moved fails before merge, not in the APK build after it.
 *
 * Prebuild runs in a copy of the project in a temporary folder: it needs a fresh `android/` (a
 * stale one keeps the old template, where a moved anchor still matches), and it rewrites
 * package.json's scripts. The copy leaves a local `android/` and package.json alone, even when a
 * run is killed.
 *
 * `--in-place` prebuilds in the project itself, for a fresh CI checkout whose Gradle steps need
 * `android/` there.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
/** Top-level folders the copy leaves out: generated, or not needed by prebuild. */
const LEFT_OUT = new Set([
  '.git',
  'node_modules',
  'android',
  'ios',
  '.expo',
  '.yarn',
  'dist',
  'web-build',
  'playwright-report',
  'test-results',
]);

/** Runs prebuild in `cwd` and returns its exit code. */
function prebuild(cwd: string): number {
  const { status, error } = spawnSync(
    'npx',
    ['expo', 'prebuild', '--platform', 'android', '--no-install'],
    {
      cwd,
      stdio: 'inherit',
      // Skips Expo's API, so it can't fail the check; the template still comes from npm.
      env: { ...process.env, EXPO_OFFLINE: '1' },
      // npx is a .cmd file on Windows.
      shell: process.platform === 'win32',
    },
  );
  if (error) console.error(error);
  return status ?? 1;
}

if (process.argv.includes('--in-place')) {
  process.exitCode = prebuild(ROOT);
} else {
  // Ctrl-C or a cancelled job signals prebuild too; listening keeps Node alive to delete the copy.
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => {});
  const copy = mkdtempSync(join(tmpdir(), 'outs-check-native-'));
  try {
    cpSync(ROOT, copy, {
      recursive: true,
      filter: (source) => dirname(source) !== ROOT || !LEFT_OUT.has(basename(source)),
    });
    // A junction on Windows, which needs no special permission.
    symlinkSync(join(ROOT, 'node_modules'), join(copy, 'node_modules'), 'junction');
    process.exitCode = prebuild(copy);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}
