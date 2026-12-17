import { Text } from '@reactive/silk-native';
import type { ReactNode } from 'react';

import { useBrand } from '../theme/useBrand';
import { Felt } from './Felt';

/** A plain answer on felt, where there is no action to show: a made hand, no outs, no price yet. */
export function Note({ children }: { children: ReactNode }) {
  const brand = useBrand();
  return (
    <Felt>
      <Text role="body" style={{ color: brand('text') }}>
        {children}
      </Text>
    </Felt>
  );
}
