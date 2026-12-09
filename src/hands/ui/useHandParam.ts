import { useLocalSearchParams } from 'expo-router';

import { useHydrated } from '../../theme/useHydrated';

/**
 * The page's `hand` search param, once it may be read: undefined on the
 * pre-rendered first render, which knows no search params.
 */
export function useHandParam(): string | undefined {
  const hydrated = useHydrated();
  const { hand } = useLocalSearchParams<{ hand?: string }>();
  return hydrated ? hand : undefined;
}
