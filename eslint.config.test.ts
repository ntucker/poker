import { describe, expect, it } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

// Each ban must fire wherever it applies, alongside the others: bans sharing one rule id would
// replace each other's options in the folders where more than one applies.
const banned = `
import { StatusBar } from 'react-native';
import { handKey } from '../hands/cards';
export const used = [StatusBar, handKey];
`;

// ESLint runs in its own process: the Expo test environment breaks ESLint's module loading.
function bansIn(filePath: string): string[] {
  const eslint = path.join(path.dirname(require.resolve('eslint/package.json')), 'bin/eslint.js');
  const { stdout } = spawnSync(
    process.execPath,
    [eslint, '--stdin', '--stdin-filename', filePath, '--format', 'json'],
    { cwd: __dirname, input: banned, encoding: 'utf8' },
  );
  const results = JSON.parse(stdout) as { messages: { ruleId: string | null }[] }[];
  return results
    .flatMap((result) => result.messages)
    .map((message) => message.ruleId ?? '')
    .filter((ruleId) => ruleId.startsWith('ban/'))
    .sort();
}

describe('eslint import bans', () => {
  it('applies every ban to a screen', () => {
    expect(bansIn('src/app/probe.tsx')).toEqual(['ban/hand-codes', 'ban/status-bar']);
  }, 60_000);

  it('applies the status-bar ban outside screens and where the hand-code ban is lifted', () => {
    expect(bansIn('src/lib/probe.ts')).toEqual(['ban/status-bar']);
    expect(bansIn('src/hands/ui/ChartGrid.tsx')).toEqual(['ban/status-bar']);
  }, 60_000);
});
