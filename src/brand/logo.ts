import type { SpaceStep } from '@reactive/silk-core';

/**
 * How the logo is laid out: the `logo` mark, then the wordmark under it in the
 * theme's headingXl type. The home screen and the README image both read this.
 */
export const logoLayout = {
  markHeight: 80,
  gap: '4',
  wordmark: 'outs',
} as const satisfies { markHeight: number; gap: `${SpaceStep}`; wordmark: string };
