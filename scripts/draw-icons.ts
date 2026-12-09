/**
 * Draws Outs' app icons, favicon and splash image from the mark's geometry
 * (src/brand/mark.ts), and the README's logo and palette images. Run
 * `yarn icons` after changing the mark or palette; never edit the PNGs by hand.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { Resvg, type ResvgRenderOptions } from '@resvg/resvg-js';

import { logoLayout } from '../src/brand/logo';
import { drawMark, type MarkShape } from '../src/brand/mark';
import { markToSvg } from '../src/brand/markSvg';
import { brand, brandColor, oklchLabel, type BrandColor, type Scheme } from '../src/brand/palette';
import { themes } from '../src/theme/theme';

const ROOT = join(import.meta.dirname, '..');
const SIZE = 1024;
const ground = brandColor('dark', 'ground');
const mark = drawMark('icon', 'dark');

function svgDocument(width: number, height: number, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}

/** An SVG canvas of SIZE with the mark centred, taking `share` of the width. */
function canvas(
  share: number,
  background: string | null,
  body: (scale: number, x: number, y: number) => string,
) {
  const scale = (SIZE * share) / mark.width;
  const x = (SIZE - mark.width * scale) / 2;
  const y = (SIZE - mark.height * scale) / 2;
  const bg = background ? `<rect width="${SIZE}" height="${SIZE}" fill="${background}"/>` : '';
  return svgDocument(SIZE, SIZE, bg + body(scale, x, y));
}

// The weights the README images use. Files, not buffers: resvg-js ignores
// fitTo when given fontBuffers.
const resolveFromRoot = createRequire(import.meta.url).resolve;
const font = {
  fontFiles: ['400Regular/Inter_400Regular.ttf', '800ExtraBold/Inter_800ExtraBold.ttf'].map(
    (file) => resolveFromRoot(`@expo-google-fonts/inter/${file}`),
  ),
  loadSystemFonts: false,
  defaultFontFamily: 'Inter',
};

type FitTo = NonNullable<ResvgRenderOptions['fitTo']>;

/** Renders `svg` to `path`, relative to the repository root. */
function write(path: string, svg: string, fitTo: FitTo = { mode: 'width', value: SIZE }) {
  const png = new Resvg(svg, { fitTo, font }).render().asPng();
  mkdirSync(dirname(join(ROOT, path)), { recursive: true });
  writeFileSync(join(ROOT, path), png);
  console.log(`wrote ${path}`);
}

const colored = (scale: number, x: number, y: number) => markToSvg(mark, x, y, scale);

/**
 * Android's themed icon is one color with transparency: the chips are solid
 * and their edge bands are cut out, so the mark still reads.
 */
const monochrome = (scale: number, x: number, y: number) => {
  const paint = (shape: MarkShape, edge: string): MarkShape => ({
    ...shape,
    fill: shape.part === 'slot' ? undefined : shape.part === 'edge' ? edge : 'white',
    stroke: shape.part === 'slot' ? 'white' : undefined,
  });
  const silhouette = { ...mark, shapes: mark.shapes.map((shape) => paint(shape, 'black')) };
  const solid = {
    ...mark,
    shapes: mark.shapes.filter((s) => s.part !== 'edge').map((s) => paint(s, 'white')),
  };
  return `<mask id="m">${markToSvg(silhouette, x, y, scale)}</mask><g mask="url(#m)">${markToSvg(solid, x, y, scale)}</g>`;
};

// iOS and the store icon: full bleed, the system rounds the corners.
write('assets/icon.png', canvas(0.6, ground, colored));
// Android adaptive icon: the mark inside the 66/108 safe circle.
write('assets/android-icon-foreground.png', canvas(0.42, null, colored));
write(
  'assets/android-icon-background.png',
  canvas(0, ground, () => ''),
);
write('assets/android-icon-monochrome.png', canvas(0.42, null, monochrome));
write('assets/splash-icon.png', canvas(0.6, null, colored));
write('assets/favicon.png', canvas(0.72, ground, colored), { mode: 'width', value: 48 });

// README images, in docs/brand/ so they stay out of the app bundle. They are
// transparent, so they sit on GitHub's own dark or light page, and drawn at
// twice their size for high-density screens. README.md shows each at its SVG
// width: keep its <img width> in step with LOGO_WIDTH and the palette's width.
const README_ZOOM: FitTo = { mode: 'zoom', value: 2 };
const LOGO_WIDTH = 220;

/** The logo as the home screen lays it out (src/brand/logo.ts). */
function logo(scheme: Scheme) {
  const { semantic } = themes[scheme];
  const type = semantic.typography.headingXl;
  const gap = semantic.space[logoLayout.gap];
  const drawing = drawMark('logo', scheme);
  const scale = logoLayout.markHeight / drawing.height;
  const lineHeight = type.size * type.lineHeight;
  const wordmarkTop = logoLayout.markHeight + gap;
  // Inter's baseline sits about 0.8 of a line down; close enough for an image.
  const wordmark = `<text x="${LOGO_WIDTH / 2}" y="${wordmarkTop + lineHeight * 0.8}" text-anchor="middle" font-weight="${type.weight}" font-size="${type.size}" fill="${semantic.color.textPrimary}">${logoLayout.wordmark}</text>`;
  const markSvg = markToSvg(drawing, (LOGO_WIDTH - drawing.width * scale) / 2, 0, scale);
  return svgDocument(LOGO_WIDTH, wordmarkTop + lineHeight, markSvg + wordmark);
}

/**
 * Every distinct brand color, as a swatch on the scheme's ground labelled with
 * its OKLCH value. A color with the same value as an earlier one is left out.
 */
function palette(scheme: Scheme) {
  const { color } = themes[scheme].semantic;
  const label = (name: BrandColor) => oklchLabel(scheme, name);
  const value = (name: BrandColor) => brand[scheme][name].join(' ');
  const names = (Object.keys(brand[scheme]) as BrandColor[]).filter(
    (name, i, all) => all.findIndex((other) => value(other) === value(name)) === i,
  );
  const cols = 3;
  const rows = Math.ceil(names.length / cols);
  const cell = { width: 224, height: 76 };
  const swatch = 56;
  // The last column needs only its swatch and longest label, not a gap after it.
  const lastColumn = 208;
  const pad = 24;
  const width = (cols - 1) * cell.width + lastColumn + pad * 2;
  const height = (rows - 1) * cell.height + swatch + pad * 2;
  const items = names.map((name, i) => {
    const x = pad + (i % cols) * cell.width;
    const y = pad + Math.floor(i / cols) * cell.height;
    const r = swatch / 2;
    const textX = x + swatch + 10;
    return `<circle cx="${x + r}" cy="${y + r}" r="${r - 0.5}" fill="${brandColor(scheme, name)}" stroke="${brandColor(scheme, 'navy')}" stroke-opacity="0.5"/><text x="${textX}" y="${y + 24}" font-weight="800" font-size="16" fill="${color.textPrimary}">${name}</text><text x="${textX}" y="${y + 44}" font-size="13" fill="${color.textSecondary}">${label(name)}</text>`;
  });
  const background = `<rect width="${width}" height="${height}" rx="20" fill="${color.surface}"/>`;
  return svgDocument(width, height, background + items.join(''));
}

for (const scheme of ['dark', 'light'] as const) {
  write(`docs/brand/logo-${scheme}.png`, logo(scheme), README_ZOOM);
  write(`docs/brand/palette-${scheme}.png`, palette(scheme), README_ZOOM);
}
