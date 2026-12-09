import { describe, expect, it } from '@jest/globals';

import { storageKey } from './key';

describe('storageKey', () => {
  it("prefixes a key with the app's name", () => {
    expect(storageKey('progress')).toBe('outs:progress');
  });
});
