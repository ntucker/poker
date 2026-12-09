import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import type { Scheme } from '../brand/palette';

/**
 * The scheme the pre-rendered page is drawn in. The first render can't read the
 * device's preference, so the web page hydrates in this one and then switches.
 */
export const PRERENDER_SCHEME: Scheme = 'dark';

function subscribe(onChange: () => void) {
  const subscription = Appearance.addChangeListener(onChange);
  return () => subscription.remove();
}

function current(): Scheme {
  return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
}

/** The device's light or dark preference; dark when it states none. */
export function useScheme(): Scheme {
  return useSyncExternalStore(subscribe, current, () => PRERENDER_SCHEME);
}
