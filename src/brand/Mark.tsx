import Svg, { Rect } from 'react-native-svg';

import { drawMark, type MarkVariant } from './mark';
import type { Scheme } from './palette';

export interface MarkProps {
  readonly variant: MarkVariant;
  readonly scheme: Scheme;
  /** Drawn height in points; the width follows the mark's proportions. */
  readonly height: number;
}

/** The "missing chip" mark, drawn from the same geometry as the app icons. */
export function Mark({ variant, scheme, height }: MarkProps) {
  const drawing = drawMark(variant, scheme);
  const width = (drawing.width / drawing.height) * height;
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 ${drawing.width} ${drawing.height}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {drawing.shapes.map((shape, i) => (
        <Rect
          key={i}
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          rx={shape.radius}
          fill={shape.fill ?? 'none'}
          stroke={shape.stroke}
          strokeWidth={shape.strokeWidth}
        />
      ))}
    </Svg>
  );
}
