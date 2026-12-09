import { oklch } from '@reactive/silk-core/color';

/** One color in OKLCH: lightness 0–1, chroma, hue in degrees. */
export type Lch = readonly [l: number, c: number, h: number];

export type Scheme = 'light' | 'dark';

/**
 * The colors of the chip set Outs is themed from. Each chip keeps its hue and
 * chroma in both schemes; only lightness changes.
 */
export const brand = {
  dark: {
    ground: [0.2, 0, 286],
    surface: [0.32, 0.03, 263],
    text: [0.94, 0.02, 83],
    textSecondary: [0.84, 0.01, 300],
    teal: [0.77, 0.07, 210],
    mauve: [0.72, 0.11, 348],
    plum: [0.66, 0.05, 324],
    coral: [0.73, 0.13, 25],
    blue: [0.72, 0.12, 255],
    navy: [0.42, 0.03, 263],
    cream: [0.94, 0.02, 83],
  },
  light: {
    ground: [0.94, 0.02, 83],
    surface: [0.98, 0.01, 83],
    text: [0.3, 0.05, 324],
    textSecondary: [0.44, 0.04, 324],
    teal: [0.5, 0.07, 210],
    mauve: [0.46, 0.11, 348],
    plum: [0.44, 0.05, 324],
    coral: [0.56, 0.13, 25],
    blue: [0.52, 0.12, 255],
    navy: [0.32, 0.03, 263],
    cream: [0.94, 0.02, 83],
  },
} as const satisfies Record<Scheme, Record<string, Lch>>;

export type BrandColor = keyof (typeof brand)['dark'];

/** The accent each scheme leads with: teal on the dark felt, mauve on cream. */
export const accentOf = { dark: 'teal', light: 'mauve' } as const satisfies Record<
  Scheme,
  BrandColor
>;

/** A brand color as the sRGB string React Native draws. */
export function brandColor(scheme: Scheme, name: BrandColor): string {
  const [l, c, h] = brand[scheme][name];
  return oklch(l, c, h);
}

/** A brand color in CSS OKLCH notation, for labels such as the README's palette image. */
export function oklchLabel(scheme: Scheme, name: BrandColor): string {
  const [l, c, h] = brand[scheme][name];
  return `oklch(${Math.round(l * 100)}% ${c.toFixed(2)} ${h})`;
}
