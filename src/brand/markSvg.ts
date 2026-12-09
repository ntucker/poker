import type { MarkDrawing } from './mark';

/**
 * The mark as SVG markup, placed at (`x`, `y`) and scaled by `scale`, for the
 * icon script. Same geometry as `Mark`, which draws it with react-native-svg.
 */
export function markToSvg(drawing: MarkDrawing, x: number, y: number, scale: number): string {
  const rects = drawing.shapes.map((shape) => {
    const stroke = shape.stroke
      ? ` stroke="${shape.stroke}" stroke-width="${shape.strokeWidth}"`
      : '';
    return `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" rx="${shape.radius}" fill="${shape.fill ?? 'none'}"${stroke}/>`;
  });
  return `<g transform="translate(${x} ${y}) scale(${scale})">${rects.join('')}</g>`;
}
