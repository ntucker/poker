// Android has no localStorage of its own: this gives it one backed by SQLite.
// On the web it does nothing and is left out of the bundle.
import 'expo-sqlite/localStorage/install';

import { storageKey } from './key';

/**
 * The value saved on the device under `name`, or `undefined` when nothing is
 * saved or it can't be read. Call it only after the first render: the
 * pre-rendered page has no storage.
 */
export function loadSaved(name: string): unknown {
  try {
    const raw = globalThis.localStorage.getItem(storageKey(name));
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * Save a JSON value on the device under `name`. A failed save (storage full
 * or blocked) keeps the app working: the value lasts until the app closes.
 */
export function save(name: string, value: unknown): void {
  try {
    globalThis.localStorage.setItem(storageKey(name), JSON.stringify(value));
  } catch {
    // Nothing to do: the store already shows the value.
  }
}
