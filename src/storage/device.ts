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
  if (memory.has(name)) return memory.get(name);
  try {
    const raw = globalThis.localStorage.getItem(storageKey(name));
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * Values saved while the app runs. A failed save (storage full or blocked)
 * still keeps its value here, so later reads agree until the app closes.
 */
const memory = new Map<string, unknown>();

/** Save a JSON value on the device under `name`. */
export function save(name: string, value: unknown): void {
  memory.set(name, value);
  try {
    globalThis.localStorage.setItem(storageKey(name), JSON.stringify(value));
  } catch {
    // The value is kept in memory; nothing else to do.
  }
}
