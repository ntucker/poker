import type { SpaceStep } from '@reactive/silk-core';

/**
 * How the logo is laid out: the `logo` mark, then the wordmark under it in the
 * theme's headingXl type. The README image draws it; the app header has a
 * smaller lockup of its own (ui/AppChrome.tsx).
 */
export const logoLayout = {
  markHeight: 80,
  gap: '4',
  wordmark: 'outs',
} as const satisfies { markHeight: number; gap: `${SpaceStep}`; wordmark: string };
