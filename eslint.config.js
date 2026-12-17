// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// The system bars' style is set natively (plugins/withSystemBarsFollowScheme.ts); React Native's
// StatusBar would set it in a way Android Modals don't copy.
const statusBarMessage =
  'The system bars follow the scheme natively: see plugins/withSystemBarsFollowScheme.ts.';
const statusBarPaths = [
  {
    name: 'expo-status-bar',
    message: statusBarMessage,
  },
  {
    name: 'react-native',
    importNames: ['StatusBar'],
    message: statusBarMessage,
  },
];

module.exports = defineConfig([
  expoConfig,
  {
    rules: { 'no-restricted-imports': ['error', { paths: statusBarPaths }] },
  },
  {
    // Screens show a hand as cards through HandCards, never as a code like "T9s", and a board
    // through BoardCards.
    files: ['src/app/**', 'src/**/ui/**'],
    ignores: [
      'src/hands/ui/ChartGrid.tsx',
      'src/hands/ui/HandCards.tsx',
      'src/hands/ui/BoardCards.tsx',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          // Repeated: this rule's options here replace the ones set for all files above.
          paths: statusBarPaths,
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
      ],
    },
  },
  {
    ignores: ['dist/*', '.expo/*', 'vendor/*', 'playwright-report/*', 'test-results/*'],
  },
]);
