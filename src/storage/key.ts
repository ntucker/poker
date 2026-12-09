/**
 * The name to save something under on the device. GitHub Pages serves every
 * project site from one origin, so browser storage is shared with other sites:
 * every key carries the app's prefix, and a PR preview adds its own (CI sets
 * EXPO_PUBLIC_STORAGE_PREFIX) so it never reads or overwrites the live app's.
 */
export function storageKey(name: string): string {
  return `${process.env.EXPO_PUBLIC_STORAGE_PREFIX ?? 'outs'}:${name}`;
}
