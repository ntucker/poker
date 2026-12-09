/**
 * Draws Outs' app icons, favicon and splash image from the mark's geometry
 * (src/brand/mark.ts). Run `yarn icons` after changing the mark or palette;
 * never edit the PNGs by hand.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Resvg } from '@resvg/resvg-js';

import { drawMark, type MarkShape } from '../src/brand/mark';
import { markToSvg } from '../src/brand/markSvg';
import { brandColor } from '../src/brand/palette';

const ASSETS = join(import.meta.dirname, '..', 'assets');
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

function write(name: string, svg: string, width = SIZE) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
  writeFileSync(join(ASSETS, name), png);
  console.log(`wrote assets/${name}`);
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
