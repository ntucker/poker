import { useLocalSearchParams } from 'expo-router';

import { useHydrated } from '../theme/useHydrated';

/**
 * One of the page's search params, once it may be read: undefined on the pre-rendered first
 * render, which knows no search params.
 */
export function useSearchParam(name: string): string | undefined {
  const hydrated = useHydrated();
  const value = useLocalSearchParams<Record<string, string | undefined>>()[name];
  return hydrated ? value : undefined;
}
