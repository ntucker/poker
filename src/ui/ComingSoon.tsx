import { Pressable, Tooltip } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

export interface ComingSoonProps {
  /** The control's name, as it reads on screen. */
  readonly label: string;
  /** What is coming, for the tooltip: "the pre-flop advisor". */
  readonly feature: string;
  readonly role?: 'button' | 'tab';
  readonly side?: 'top' | 'bottom';
  /** The box the tooltip opens from. */
  readonly style?: ViewStyle;
  /** The pressable's own box. */
  readonly pressStyle?: ViewStyle;
  readonly children: ReactNode;
}

/** A control for a tool that isn't built yet: shown disabled, a tap says so. */
export function ComingSoon({
  label,
  feature,
  role = 'button',
  side = 'top',
  style,
  pressStyle,
  children,
}: ComingSoonProps) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger style={style}>
        <Pressable role={role} disabled aria-label={`${label}, coming soon`} style={pressStyle}>
          {/* Nothing inside may take the tap, so it reaches the tooltip. */}
          <View pointerEvents="none">{children}</View>
        </Pressable>
      </Tooltip.Trigger>
      <Tooltip.Content side={side} align="start">
        Coming soon: {feature}
      </Tooltip.Content>
    </Tooltip.Root>
  );
}
