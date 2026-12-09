/**
 * Draws Outs' app icons, favicon and splash image from the mark's geometry
 * (src/brand/mark.ts), and the README's logo and palette images. Run
 * `yarn icons` after changing the mark or palette; never edit the PNGs by hand.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { Resvg } from '@resvg/resvg-js';

import { drawMark, type MarkShape } from '../src/brand/mark';
import { markToSvg } from '../src/brand/markSvg';
import { brand, brandColor, type BrandColor, type Scheme } from '../src/brand/palette';

const ROOT = join(import.meta.dirname, '..');
const ASSETS = join(ROOT, 'assets');
/** Images for the README, kept out of the app bundle. */
const DOCS = join(ROOT, 'docs', 'brand');
const SIZE = 1024;
const ground = brandColor('dark', 'ground');
const mark = drawMark('icon', 'dark');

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
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${bg}${body(scale, x, y)}</svg>`;
}

const INTER = join(ROOT, 'node_modules', '@expo-google-fonts', 'inter');
const font = {
  fontFiles: ['400Regular/Inter_400Regular.ttf', '800ExtraBold/Inter_800ExtraBold.ttf'].map((f) =>
    join(INTER, f),
  ),
  loadSystemFonts: false,
  defaultFontFamily: 'Inter',
};

function write(name: string, svg: string, width = SIZE, dir = ASSETS) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: width }, font }).render().asPng();
  writeFileSync(join(dir, name), png);
  console.log(`wrote ${relative(ROOT, join(dir, name))}`);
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
write('icon.png', canvas(0.6, ground, colored));
// Android adaptive icon: the mark inside the 66/108 safe circle.
write('android-icon-foreground.png', canvas(0.42, null, colored));
write(
  'android-icon-background.png',
  canvas(0, ground, () => ''),
);
write('android-icon-monochrome.png', canvas(0.42, null, monochrome));
write('splash-icon.png', canvas(0.6, null, colored));
write('favicon.png', canvas(0.72, ground, colored), 48);

// README images: transparent, so they sit on GitHub's own dark or light page.
mkdirSync(DOCS, { recursive: true });

/** The logo as the home screen shows it: four chips, the empty slot, and "outs" under them. */
function logo(scheme: Scheme) {
  const drawing = drawMark('logo', scheme);
  const width = 220;
  const x = (width - drawing.width) / 2;
  const textY = drawing.height + 48;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${textY + 12}">${markToSvg(drawing, x, 0, 1)}<text x="${width / 2}" y="${textY}" text-anchor="middle" font-family="Inter" font-weight="800" font-size="48" letter-spacing="-1" fill="${brandColor(scheme, 'text')}">outs</text></svg>`;
  return { svg, width };
}

const SWATCHES: readonly BrandColor[] = [
  'ground',
  'surface',
  'text',
  'teal',
  'mauve',
  'coral',
  'blue',
  'plum',
  'navy',
];

/** Each brand color as a swatch on the scheme's ground, labelled with its OKLCH value. */
function palette(scheme: Scheme) {
  const cols = 3;
  const cell = { width: 224, height: 76 };
  const pad = 24;
  const width = cols * cell.width + pad * 2 - 16;
  const height = Math.ceil(SWATCHES.length / cols) * cell.height + pad * 2 - 12;
  const items = SWATCHES.map((name, i) => {
    const x = pad + (i % cols) * cell.width;
    const y = pad + Math.floor(i / cols) * cell.height;
    const [l, c, h] = brand[scheme][name];
    const value = `oklch(${Math.round(l * 100)}% ${c.toFixed(2)} ${h})`;
    return `<circle cx="${x + 28}" cy="${y + 28}" r="27.5" fill="${brandColor(scheme, name)}" stroke="${brandColor(scheme, 'navy')}" stroke-opacity="0.5"/><text x="${x + 66}" y="${y + 24}" font-weight="800" font-size="16" fill="${brandColor(scheme, 'text')}">${name}</text><text x="${x + 66}" y="${y + 44}" font-size="13" fill="${brandColor(scheme, 'textSecondary')}">${value}</text>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="Inter"><rect width="${width}" height="${height}" rx="20" fill="${brandColor(scheme, 'ground')}"/>${items.join('')}</svg>`;
  return { svg, width };
}

for (const scheme of ['dark', 'light'] as const) {
  // At twice their size, for sharp edges on high-density screens.
  for (const [name, image] of [
    ['logo', logo(scheme)],
    ['palette', palette(scheme)],
  ] as const) {
    write(`${name}-${scheme}.png`, image.svg, 2 * image.width, DOCS);
  }
}
