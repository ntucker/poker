import { Pressable, Tooltip } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';

export interface ComingSoonProps {
  /** What it will be, for screen readers and the tooltip. */
  readonly label: string;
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
          {children}
        </Pressable>
      </Tooltip.Trigger>
      <Tooltip.Content side={side} align="start">
        Coming soon: {label}
      </Tooltip.Content>
    </Tooltip.Root>
  );
}
