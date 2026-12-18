import { describe, expect, it, jest } from '@jest/globals';

import { PRESENTED } from '../opponents/calls';
import { getCallsTable } from './CallsTable';

// Jest gives every asset the same stand-in (__mocks__/binAsset.js), so read the file from disk.
jest.mock('../assets/bundledFile', () => ({
  readBundledFile: async () =>
    jest
      .requireActual<typeof import('node:fs')>('node:fs')
      .readFileSync(`${__dirname}/../opponents/math/calls.bin`),
}));

describe('getCallsTable', () => {
  it('loads the calls table', async () => {
    const table = await getCallsTable();
    expect(table.rangeOf).toHaveLength(PRESENTED.length);
  });
});
