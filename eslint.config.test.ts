import { describe, expect, it } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

// Each ban must fire wherever it applies, alongside the others: bans sharing one rule id would
// replace each other's options in the folders where more than one applies.
const bannedImportsSource = `
import { StatusBar } from 'react-native';
import { handKey } from '../hands/cards';
import { PlayingCard } from '../ui/PlayingCard';
export const used = [StatusBar, handKey, PlayingCard];
`;

// ESLint runs in its own process: the Expo test environment breaks ESLint's module loading.
const eslint = path.join(path.dirname(require.resolve('eslint/package.json')), 'bin/eslint.js');

function bansIn(filePath: string): string[] {
  const { stdout, stderr, error } = spawnSync(
    process.execPath,
    [eslint, '--stdin', '--stdin-filename', filePath, '--format', 'json'],
    // spawnSync blocks Jest's own timeout, so the child gets one.
    { cwd: __dirname, input: bannedImportsSource, encoding: 'utf8', timeout: 30_000 },
  );
  if (!stdout) throw error ?? new Error(stderr);
  const results = JSON.parse(stdout) as { messages: { ruleId: string | null }[] }[];
  return results
    .flatMap((result) => result.messages)
    .map((message) => message.ruleId ?? '')
    .filter((ruleId) => ruleId.startsWith('ban/'))
    .sort();
}

describe('eslint import bans', () => {
  it('applies every ban to screens and ui folders', () => {
    // handKey and PlayingCard trip the hand-code ban; StatusBar trips the status-bar ban.
    const all = ['ban/hand-codes', 'ban/hand-codes', 'ban/status-bar'];
    expect(bansIn('src/app/probe.tsx')).toEqual(all);
    expect(bansIn('src/table/ui/probe.tsx')).toEqual(all);
  }, 60_000);

  it('applies the status-bar ban outside screens and where the hand-code ban is lifted', () => {
    expect(bansIn('src/lib/probe.ts')).toEqual(['ban/status-bar']);
    expect(bansIn('src/hands/ui/ChartGrid.tsx')).toEqual(['ban/status-bar']);
  }, 60_000);
});
