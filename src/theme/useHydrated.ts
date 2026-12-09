import { useSyncExternalStore } from 'react';

const never = () => () => {};

/**
 * False while the page draws the same output as its pre-rendered HTML, true
 * once it may read device state such as storage, search params or a random
 * deal. Always true on Android, which has no pre-rendered page.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}
