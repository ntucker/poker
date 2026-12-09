import { createTheme, generateScale } from '@reactive/silk-core/theme';
import type { Theme } from '@reactive/silk-core';

import { accentOf, brandColor, type Scheme } from '../brand/palette';

/** Peak chroma for the navy-tinted grays: a cool neutral, never a second accent. */
const GRAY_CHROMA = 0.02;

function outsTheme(scheme: Scheme): Theme {
  const c = (name: Parameters<typeof brandColor>[1]) => brandColor(scheme, name);
  return createTheme({
    colorScheme: scheme,
    palette: {
      gray: generateScale(c('navy'), scheme, { chromaCap: GRAY_CHROMA }),
      blue: generateScale(c(accentOf[scheme]), scheme),
      red: generateScale(c('coral'), scheme),
      green: generateScale(c('teal'), scheme),
    },
    semantic: {
      color: {
        surface: c('ground'),
        surfaceRaised: c('surface'),
        textPrimary: c('text'),
        textSecondary: c('textSecondary'),
      },
      // The wordmark and big numbers: Inter at its heaviest, never Silk's serif.
      typography: { headingXl: { family: 'sans', size: 40, lineHeight: 1.1, weight: 800 } },
    },
  });
}

/** Outs' Silk themes: black felt for dark, cream for light. */
export const themes: Readonly<Record<Scheme, Theme>> = {
  dark: outsTheme('dark'),
  light: outsTheme('light'),
};
