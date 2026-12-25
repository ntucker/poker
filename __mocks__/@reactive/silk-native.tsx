// Every Jest test gets this stand-in for Silk, whose index loads Reanimated, which has no native
// module under Jest (Reanimated's and worklets' own Jest mocks didn't get Silk to load). It holds
// only what tests render so far; add a component here when a test renders one.
import type { ReactNode } from 'react';
import { Pressable, Text } from 'react-native';

export { Pressable, Text };

export function Heading({ children }: { children?: ReactNode }) {
  return <Text role="heading">{children}</Text>;
}

export function Button({ children, ...rest }: { children?: ReactNode }) {
  return (
    <Pressable {...rest}>
      <Text>{children}</Text>
    </Pressable>
  );
}

export function Slider({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

export function useSliderMarkStyle() {
  return () => ({});
}

const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;

/** A tooltip's trigger draws; its content opens only on a tap, which tests don't need. */
export const Tooltip = { Root: Pass, Trigger: Pressable, Content: () => null };
