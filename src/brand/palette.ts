import { oklch } from '@reactive/silk-core/color';

/** One color in OKLCH: lightness 0–1, chroma, hue in degrees. */
export type Lch = readonly [l: number, c: number, h: number];

export type Scheme = 'light' | 'dark';

/**
 * The table the screens are laid on: a glow where the light falls at the top,
 * felt panels with an inset line, and the text that reads on them.
 */
const TABLE = {
  dark: {
    glow: [0.33, 0.03, 263],
    felt: [0.26, 0.02, 263],
    line: [0.4, 0.03, 263],
    muted: [0.76, 0.02, 263],
    onAccent: [0.2, 0, 286],
  },
  light: {
    glow: [0.89, 0.02, 83],
    felt: [0.98, 0.01, 83],
    line: [0.8, 0.02, 83],
    muted: [0.45, 0.04, 324],
    onAccent: [0.96, 0.02, 83],
  },
} as const satisfies Record<Scheme, Record<string, Lch>>;

/**
 * Chips and cards are things on the table, so they look the same in both
 * schemes. The three tier chips differ in lightness as well as hue: Play is
 * light, Mid is middling, Junk is dark.
 */
const OBJECTS = {
  chipPlay: [0.77, 0.07, 210],
  chipMid: [0.5, 0.11, 348],
  chipJunk: [0.32, 0.03, 263],
  chipEdge: [0.94, 0.02, 83],
  inkOnPlay: [0.2, 0, 286],
  inkOnMid: [0.96, 0.02, 83],
  inkOnJunk: [0.76, 0.02, 263],
  cardFace: [0.96, 0.02, 83],
  cardEdge: [0.82, 0.02, 83],
  // Four-colour suits, dark enough to read on the card face.
  spades: [0.3, 0.03, 263],
  hearts: [0.5, 0.15, 25],
  diamonds: [0.5, 0.15, 255],
  clubs: [0.48, 0.09, 210],
  shadow: [0.1, 0, 286],
} as const satisfies Record<string, Lch>;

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
    ...TABLE.dark,
    ...OBJECTS,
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
    ...TABLE.light,
    ...OBJECTS,
  },
} as const satisfies Record<Scheme, Record<string, Lch>>;

export type BrandColor = keyof (typeof brand)['dark'];

/** The accent each scheme leads with: teal on the dark felt, mauve on cream. */
export const accentOf = { dark: 'teal', light: 'mauve' } as const satisfies Record<
  Scheme,
  BrandColor
>;

/** A brand color as the sRGB string React Native draws, optionally see-through. */
export function brandColor(scheme: Scheme, name: BrandColor, alpha?: number): string {
  const key = `${scheme} ${name} ${alpha}`;
  let color = converted.get(key);
  if (color === undefined) {
    const [l, c, h] = brand[scheme][name];
    color = oklch(l, c, h, alpha);
    converted.set(key, color);
  }
  return color;
}

/** Colors already converted, since screens such as the chart ask for the same few hundreds of times. */
const converted = new Map<string, string>();

/** A brand color in CSS OKLCH notation, for labels. */
export function oklchLabel(scheme: Scheme, name: BrandColor): string {
  const [l, c, h] = brand[scheme][name];
  return `oklch(${Math.round(l * 100)}% ${c.toFixed(2)} ${h})`;
}
