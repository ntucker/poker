import { describe, expect, it } from '@jest/globals';
import { checkThemeContrast } from '@reactive/silk-core/theme';

import { themes } from './theme';

describe('themes', () => {
  it.each(['dark', 'light'] as const)('%s passes Silk contrast checks', (scheme) => {
    expect(checkThemeContrast(themes[scheme]).violations).toEqual([]);
  });
});
