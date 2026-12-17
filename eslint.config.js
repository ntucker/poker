// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const { builtinRules } = require('eslint/use-at-your-own-risk');
const expoConfig = require('eslint-config-expo/flat');

// Each import ban is its own rule, `ban/<name>`: ESLint's `no-restricted-imports` under another
// id. A block that sets a rule replaces that rule's options from earlier blocks, so bans sharing
// one rule would drop each other; under separate ids they add up. Add a ban to `bans`, never as
// `no-restricted-imports`. In an entry, `files` and `ignores` scope the ban; every other key is
// the rule's options. eslint.config.test.ts checks that the bans fire together.
const statusBarMessage =
  'The system bars follow the scheme natively: see plugins/withSystemBarsFollowScheme.ts.';

const bans = {
  // The system bars' style is set natively (plugins/withSystemBarsFollowScheme.ts); React
  // Native's StatusBar would set it in a way Android Modals don't copy.
  'status-bar': {
    paths: [
      { name: 'expo-status-bar', message: statusBarMessage },
      {
        name: 'react-native',
        importNames: ['StatusBar'],
        message: statusBarMessage,
      },
    ],
  },
  // Screens show a hand as cards through HandCards, never as a code like "T9s", and a board
  // through BoardCards.
  'hand-codes': {
    files: ['src/app/**', 'src/**/ui/**'],
    ignores: [
      'src/hands/ui/ChartGrid.tsx',
      'src/hands/ui/HandCards.tsx',
      'src/hands/ui/BoardCards.tsx',
    ],
    patterns: [
      {
        group: ['**/hands/cards', '../cards', './cards'],
        importNames: ['handKey'],
        message:
          'Show a hand with <HandCards hand={...} />. Only the chart grid writes hand codes.',
      },
      {
        group: ['**/ui/PlayingCard'],
        importNames: ['PlayingCard'],
        message:
          'Show a hand with <HandCards /> or a board with <BoardCards />, which draw the cards.',
      },
    ],
  },
};

// ESLint exports its built-in rules only from `use-at-your-own-risk`; if an upgrade moves them,
// linting fails on the missing `ban/*` rules rather than skipping the bans.
const restrictedImports = builtinRules.get('no-restricted-imports');

module.exports = defineConfig([
  expoConfig,
  {
    plugins: {
      ban: {
        rules: Object.fromEntries(Object.keys(bans).map((name) => [name, restrictedImports])),
      },
    },
  },
  ...Object.entries(bans).map(([name, { files, ignores, ...options }]) => ({
    ...(files && { files }),
    ...(ignores && { ignores }),
    rules: { [`ban/${name}`]: ['error', options] },
  })),
  {
    ignores: ['dist/*', '.expo/*', 'vendor/*', 'playwright-report/*', 'test-results/*'],
  },
]);
