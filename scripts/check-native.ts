/**
 * Runs the config plugins against Expo's current Android template, as CI does: `expo prebuild`
 * into a fresh `android/` (generated, never committed). Prebuild rewrites package.json's
 * scripts, so this puts the file back.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const PACKAGE_JSON = join(ROOT, 'package.json');

const packageJson = readFileSync(PACKAGE_JSON);
// A stale android/ keeps the old template, so a plugin anchor that moved would still match.
rmSync(join(ROOT, 'android'), { recursive: true, force: true });
try {
  execFileSync('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install'], {
    cwd: ROOT,
    stdio: 'inherit',
    // Skips Expo's API, so it can't fail the check; the template still comes from npm.
    env: { ...process.env, EXPO_OFFLINE: '1' },
    // npx is a .cmd file on Windows.
    shell: process.platform === 'win32',
  });
} finally {
  writeFileSync(PACKAGE_JSON, packageJson);
}
