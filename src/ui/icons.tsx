import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

interface IconProps {
  readonly color: string;
  readonly size?: number;
}

const stroke = (color: string) =>
  ({ fill: 'none', stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' }) as const;

/** A person: the number of players. */
export function PlayersIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke(color)}>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21c0-4 3.5-7 8-7s8 3 8 7" />
    </Svg>
  );
}

/** Two fanned cards: starting hands. */
export function HandsIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke(color)}>
      <Rect x={4} y={5} width={10} height={14} rx={2} transform="rotate(-8 9 12)" />
      <Rect x={10} y={5} width={10} height={14} rx={2} transform="rotate(8 15 12)" />
    </Svg>
  );
}

/** A table seen from above: decisions before the flop. */
export function PreflopIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke(color)}>
      <Ellipse cx={12} cy={12} rx={9} ry={5.5} />
      <Circle cx={12} cy={19} r={1.6} fill={color} />
      <Circle cx={4.5} cy={6.5} r={1.2} fill={color} />
      <Circle cx={19.5} cy={6.5} r={1.2} fill={color} />
    </Svg>
  );
}

/** A chip with its edge spots: the odds of hitting a draw. */
export function OutsIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke(color)}>
      <Circle cx={12} cy={12} r={8.5} strokeDasharray="4.4 4.5" strokeWidth={3} />
      <Circle cx={12} cy={12} r={4} />
    </Svg>
  );
}

/** An i in a circle: more about this. */
export function InfoIcon({ color, size = 18 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke(color)}>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 11v6M12 7.5v.01" strokeWidth={2.2} />
    </Svg>
  );
}

/** An arrow turning back: take back the last step. */
export function UndoIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke(color)}>
      <Path d="M9 5 4 10l5 5" strokeLinejoin="round" />
      <Path d="M4 10h10a6 6 0 0 1 0 12h-3" />
    </Svg>
  );
}

/** A cross: close what is open. */
export function CloseIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke(color)}>
      <Path d="M6 6l12 12M18 6 6 18" />
    </Svg>
  );
}

/** A camera: read cards with it. */
export function CameraIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke(color)}>
      <Path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" />
      <Circle cx={12} cy={13} r={3.5} />
    </Svg>
  );
}
