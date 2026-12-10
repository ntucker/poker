import { describe, expect, it, jest } from '@jest/globals';

import { loadSaved, save } from './device';

jest.mock('expo-sqlite/localStorage/install', () => ({}));

describe('device storage', () => {
  it('keeps a value for this run when the device refuses to save it', () => {
    const refusing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    Object.defineProperty(globalThis, 'localStorage', { value: refusing, configurable: true });
    expect(loadSaved('practice')).toBeUndefined();
    save('practice', { answered: 1 });
    expect(loadSaved('practice')).toEqual({ answered: 1 });
  });
});
