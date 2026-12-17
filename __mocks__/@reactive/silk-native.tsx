// Silk's index loads Reanimated, which has no native module under Jest, so every test gets this
// stand-in: Pressable and Text from React Native, Button as a pressable label, and any other
// component as a plain view around its children.
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

function Button({ children, ...rest }: { children?: ReactNode }) {
  return (
    <Pressable {...rest}>
      <Text>{children}</Text>
    </Pressable>
  );
}

function Plain({ children }: { children?: ReactNode }) {
  return <View>{children}</View>;
}

const known: Record<string, unknown> = { __esModule: true, Button, Pressable, Text };

module.exports = new Proxy(known, {
  get: (target, name) =>
    typeof name === 'string' && !(name in target) && /^[A-Z]/.test(name)
      ? Plain
      : target[name as string],
});
