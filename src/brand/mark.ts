import { brandColor, type Scheme } from './palette';

/** One rounded rectangle of the mark, in the mark's own units. */
export interface MarkShape {
  /** A chip's body, the band of edge spots across it, or the empty slot. */
  readonly part: 'chip' | 'edge' | 'slot';
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  readonly fill?: string;
  /** An outline centred on the shape's edge, as SVG strokes are. */
  readonly stroke?: string;
  readonly strokeWidth?: number;
}

export interface MarkDrawing {
  readonly width: number;
  readonly height: number;
  readonly shapes: readonly MarkShape[];
}

/**
 * - `logo`: four chips and one empty slot, a five-card hand one card short.
 * - `icon`: two chips and the empty slot, for the app icon and favicon.
 */
export type MarkVariant = 'logo' | 'icon';

type ChipSpec = { body: 'mauve' | 'teal' | 'navy' | 'plum'; edge: 'cream' | 'coral' | 'teal' };

const chips: Record<MarkVariant, readonly ChipSpec[]> = {
  logo: [
    { body: 'mauve', edge: 'cream' },
    { body: 'teal', edge: 'cream' },
    { body: 'navy', edge: 'coral' },
    { body: 'plum', edge: 'teal' },
  ],
  icon: [
    { body: 'mauve', edge: 'cream' },
    { body: 'teal', edge: 'cream' },
  ],
};

// A chip seen edge-on: a tall rounded bar with a band of edge spots across its middle.
const CHIP_WIDTH = 22;
const CHIP_HEIGHT = 80;
const CHIP_RADIUS = 7;
const EDGE_HEIGHT = 20;
const GAP = 7;
const SLOT_STROKE = 3;

/** The "missing chip" mark: chips seen edge-on in a row, then one empty slot. */
export function drawMark(variant: MarkVariant, scheme: Scheme): MarkDrawing {
  const shapes: MarkShape[] = [];
  const row = chips[variant];
  row.forEach((chip, i) => {
    const x = i * (CHIP_WIDTH + GAP);
    shapes.push({
      part: 'chip',
      x,
      y: 0,
      width: CHIP_WIDTH,
      height: CHIP_HEIGHT,
      radius: CHIP_RADIUS,
      fill: brandColor(scheme, chip.body),
    });
    shapes.push({
      part: 'edge',
      x,
      y: (CHIP_HEIGHT - EDGE_HEIGHT) / 2,
      width: CHIP_WIDTH,
      height: EDGE_HEIGHT,
      radius: 0,
      fill: brandColor(scheme, chip.edge),
    });
  });
  // Inset by half the stroke so the slot's outline ends where a chip's edge would.
  const inset = SLOT_STROKE / 2;
  shapes.push({
    part: 'slot',
    x: row.length * (CHIP_WIDTH + GAP) + inset,
    y: inset,
    width: CHIP_WIDTH - SLOT_STROKE,
    height: CHIP_HEIGHT - SLOT_STROKE,
    radius: CHIP_RADIUS - inset,
    stroke: brandColor(scheme, 'coral'),
    strokeWidth: SLOT_STROKE,
  });
  return {
    width: (row.length + 1) * CHIP_WIDTH + row.length * GAP,
    height: CHIP_HEIGHT,
    shapes,
  };
}
